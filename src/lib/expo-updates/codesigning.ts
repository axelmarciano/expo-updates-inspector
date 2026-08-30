import forge from 'node-forge';

import { parseSignatureHeader } from './sfv';
import type { CodeSigningResult, SignatureHeaderInfo } from './types';

/**
 * Custom X.509 extension holding `<projectId>,<scopeKey>` for the Expo project a
 * certificate may sign for.
 */
const EXPO_PROJECT_INFORMATION_OID =
  '1.2.840.113556.1.8000.2554.43437.254.128.102.157.7894389.20439.2.1';

export type ExpoProjectInformation = { projectId: string; scopeKey: string };

export type CodeSigningConfig = {
  /** Implicitly trusted, self-signed root certificate (PEM), embedded in the app. */
  embeddedCertificatePem: string;
  keyId: string;
  algorithm: string;
  /**
   * Evaluate the `certificate_chain` part of the response instead of trusting the
   * embedded certificate directly. Mirrors `includeManifestResponseCertificateChain`.
   */
  includeManifestResponseCertificateChain: boolean;
  /** Treat a missing `expo-signature` as "skipped" rather than an error. */
  allowUnsignedManifests: boolean;
};

/**
 * Split a concatenated PEM bundle into individual certificates.
 * Mirrors `CodeSigningConfiguration.separateCertificateChain`.
 */
export function separateCertificateChain(bundle: string): string[] {
  const startDelimiter = '-----BEGIN CERTIFICATE-----';
  const endDelimiter = '-----END CERTIFICATE-----';
  const certificates: string[] = [];

  let cursor = 0;
  for (;;) {
    const start = bundle.indexOf(startDelimiter, cursor);
    const end = bundle.indexOf(endDelimiter, cursor);
    if (start === -1 || end === -1) {
      break;
    }
    certificates.push(bundle.slice(start, end + endDelimiter.length));
    cursor = end + endDelimiter.length;
  }

  return certificates;
}

export function getExpoProjectInformation(
  certificate: forge.pki.Certificate
): ExpoProjectInformation | null {
  const extension = certificate.extensions.find((e) => e.id === EXPO_PROJECT_INFORMATION_OID);
  if (!extension) {
    return null;
  }
  // node-forge exposes an unknown extension's value as the raw OCTET STRING contents.
  const components = String(extension.value)
    .split(',')
    .map((component) => component.trim());
  if (components.length !== 2) {
    throw new Error('Invalid Expo project information extension value');
  }
  return { projectId: components[0], scopeKey: components[1] };
}

/** Key Usage "digital signature" plus Extended Key Usage "code signing" (OID 1.3.6.1.5.5.7.3.3). */
function isCodeSigningCertificate(certificate: forge.pki.Certificate): boolean {
  const keyUsage = certificate.getExtension('keyUsage') as { digitalSignature?: boolean } | undefined;
  const extKeyUsage = certificate.getExtension('extKeyUsage') as
    | { codeSigning?: boolean }
    | undefined;
  return Boolean(keyUsage?.digitalSignature) && Boolean(extKeyUsage?.codeSigning);
}

function isCertificateAuthority(certificate: forge.pki.Certificate): boolean {
  const basicConstraints = certificate.getExtension('basicConstraints') as
    | { cA?: boolean }
    | undefined;
  const keyUsage = certificate.getExtension('keyUsage') as { keyCertSign?: boolean } | undefined;
  return Boolean(basicConstraints?.cA) && Boolean(keyUsage?.keyCertSign);
}

function getPathLengthConstraint(certificate: forge.pki.Certificate): number {
  const basicConstraints = certificate.getExtension('basicConstraints') as
    | { pathLenConstraint?: number }
    | undefined;
  return basicConstraints?.pathLenConstraint ?? Number.POSITIVE_INFINITY;
}

function sameProjectInformation(
  a: ExpoProjectInformation | null,
  b: ExpoProjectInformation | null
): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  return a.projectId === b.projectId && a.scopeKey === b.scopeKey;
}

/**
 * Validate a certificate chain (leaf first, root last) and return the leaf.
 * Mirrors `CertificateChain` in the native client, including the CA, pathLen and
 * Expo-project-information constraints applied when the chain has more than one
 * certificate.
 */
export function validateCertificateChain(
  certificatePems: string[]
): forge.pki.Certificate {
  if (certificatePems.length === 0) {
    throw new Error('No code signing certificates provided');
  }

  const now = new Date();
  const chain = certificatePems.map((pem, index) => {
    let certificate: forge.pki.Certificate;
    try {
      certificate = forge.pki.certificateFromPem(pem);
    } catch (error) {
      throw new Error(`Could not parse certificate at index ${index}: ${(error as Error).message}`);
    }
    if (now < certificate.validity.notBefore || now > certificate.validity.notAfter) {
      throw new Error(
        `Certificate at index ${index} is not valid at the current date ` +
          `(valid from ${certificate.validity.notBefore.toISOString()} to ${certificate.validity.notAfter.toISOString()})`
      );
    }
    return certificate;
  });

  for (let i = 0; i < chain.length - 1; i++) {
    const certificate = chain[i];
    const issuer = chain[i + 1];
    if (certificate.issuer.hash !== issuer.subject.hash) {
      throw new Error('Certificates do not chain');
    }
    if (!issuer.verify(certificate)) {
      throw new Error(`Certificate at index ${i} was not signed by the next certificate in the chain`);
    }
  }

  const root = chain[chain.length - 1];
  if (root.issuer.hash !== root.subject.hash) {
    throw new Error('Root certificate not self-signed');
  }
  if (!root.verify(root)) {
    throw new Error('Root certificate signature is invalid');
  }

  if (chain.length > 1) {
    if (!isCertificateAuthority(root)) {
      throw new Error('Root certificate subject must be a Certificate Authority');
    }

    let lastProjectInformation = getExpoProjectInformation(root);
    let maxPathLength = getPathLengthConstraint(root);

    // Every certificate strictly between the root and the leaf.
    for (let i = chain.length - 2; i >= 1; i--) {
      const certificate = chain[i];
      if (!isCertificateAuthority(certificate)) {
        throw new Error('Non-leaf certificate subject must be a Certificate Authority');
      }

      const projectInformation = getExpoProjectInformation(certificate);
      if (lastProjectInformation !== null && !sameProjectInformation(lastProjectInformation, projectInformation)) {
        throw new Error('Expo project information must be a subset or equal of that of parent certificates');
      }
      lastProjectInformation = projectInformation;

      if (maxPathLength <= 0) {
        throw new Error('pathLenConstraint violated by intermediate certificate');
      }
      maxPathLength = Math.min(getPathLengthConstraint(certificate), maxPathLength - 1);
    }

    if (
      lastProjectInformation !== null &&
      !sameProjectInformation(lastProjectInformation, getExpoProjectInformation(chain[0]))
    ) {
      throw new Error('Expo project information must be a subset of or equal to that of parent certificates');
    }
  }

  const leaf = chain[0];
  if (!isCodeSigningCertificate(leaf)) {
    throw new Error(
      'First certificate in chain is not a code signing certificate. Must have X509v3 Key Usage: ' +
        'Digital Signature and X509v3 Extended Key Usage: Code Signing'
    );
  }
  return leaf;
}

function commonName(certificate: forge.pki.Certificate): string {
  const attribute = certificate.subject.getField('CN');
  return attribute?.value ?? '(no common name)';
}

/**
 * Verify an `expo-signature` header against a response part body.
 * Mirrors `CodeSigningConfiguration.validateSignature`.
 *
 * Only `rsa-v1_5-sha256` is implemented, matching the native clients which
 * hardcode SHA256withRSA regardless of the advertised algorithm.
 */
export function verifySignature({
  config,
  signatureHeader,
  body,
  certificateChainFromResponse,
}: {
  config: CodeSigningConfig | null;
  signatureHeader: string | null;
  body: Buffer;
  certificateChainFromResponse: string | null;
}): CodeSigningResult {
  if (!config) {
    return { result: 'skipped', reason: 'Code signing is not configured' };
  }

  if (signatureHeader === null) {
    if (config.allowUnsignedManifests) {
      return { result: 'skipped', reason: 'No expo-signature header, and unsigned responses are allowed' };
    }
    return { result: 'invalid', error: 'No expo-signature header specified' };
  }

  let info: SignatureHeaderInfo;
  try {
    info = parseSignatureHeader(signatureHeader);
  } catch (error) {
    return { result: 'invalid', error: `Could not parse expo-signature header: ${(error as Error).message}` };
  }

  try {
    let certificatePems: string[];
    if (config.includeManifestResponseCertificateChain) {
      certificatePems = [
        ...separateCertificateChain(certificateChainFromResponse ?? ''),
        config.embeddedCertificatePem,
      ];
    } else {
      if (info.keyId !== config.keyId) {
        throw new Error(
          `Key with keyid=${info.keyId} from signature not found in client configuration`
        );
      }
      certificatePems = [config.embeddedCertificatePem];
    }

    const chain = certificatePems.map((pem) => forge.pki.certificateFromPem(pem));
    const leaf = validateCertificateChain(certificatePems);

    const digest = forge.md.sha256.create();
    digest.update(body.toString('binary'));
    const isValid = (leaf.publicKey as forge.pki.rsa.PublicKey).verify(
      digest.digest().bytes(),
      forge.util.decode64(info.signature)
    );

    if (!isValid) {
      return { result: 'invalid', error: 'Incorrect signature', info };
    }

    return {
      result: 'valid',
      info,
      expoProjectInformation: getExpoProjectInformation(leaf),
      chainSubjects: chain.map(commonName),
      projectInformationMatches: null,
    };
  } catch (error) {
    return { result: 'invalid', error: (error as Error).message, info };
  }
}
