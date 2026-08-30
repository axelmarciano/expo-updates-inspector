import forge from 'node-forge';
import { beforeAll, describe, expect, it } from 'vitest';

import type { CodeSigningConfig } from '../codesigning';
import { getExpoProjectInformation, separateCertificateChain, validateCertificateChain, verifySignature } from '../codesigning';

const EXPO_PROJECT_INFORMATION_OID =
  '1.2.840.113556.1.8000.2554.43437.254.128.102.157.7894389.20439.2.1';

const NOT_BEFORE = new Date(Date.now() - 60_000);
const NOT_AFTER = new Date(Date.now() + 86_400_000);

function attributes(commonName: string) {
  return [{ name: 'commonName', value: commonName }];
}

function finish(
  certificate: forge.pki.Certificate,
  publicKey: forge.pki.rsa.PublicKey,
  subject: string,
  issuer: string
) {
  certificate.publicKey = publicKey;
  certificate.serialNumber = '01';
  certificate.validity.notBefore = NOT_BEFORE;
  certificate.validity.notAfter = NOT_AFTER;
  certificate.setSubject(attributes(subject));
  certificate.setIssuer(attributes(issuer));
}

/** Mirrors `generateSelfSignedCodeSigningCertificate` from @expo/code-signing-certificates. */
function makeSelfSignedLeaf(keyPair: forge.pki.rsa.KeyPair): forge.pki.Certificate {
  const certificate = forge.pki.createCertificate();
  finish(certificate, keyPair.publicKey, 'Test Leaf', 'Test Leaf');
  certificate.setExtensions([
    { name: 'keyUsage', critical: true, digitalSignature: true, keyCertSign: false },
    { name: 'extKeyUsage', critical: true, codeSigning: true },
  ]);
  certificate.sign(keyPair.privateKey, forge.md.sha256.create());
  return certificate;
}

function makeRootCa(keyPair: forge.pki.rsa.KeyPair): forge.pki.Certificate {
  const certificate = forge.pki.createCertificate();
  finish(certificate, keyPair.publicKey, 'Test Root CA', 'Test Root CA');
  certificate.setExtensions([
    { name: 'basicConstraints', critical: true, cA: true, pathLenConstraint: 1 },
    { name: 'keyUsage', critical: true, digitalSignature: true, keyCertSign: true },
  ]);
  certificate.sign(keyPair.privateKey, forge.md.sha256.create());
  return certificate;
}

function makeChainLeaf(
  subjectKeyPair: forge.pki.rsa.KeyPair,
  issuer: forge.pki.Certificate,
  issuerPrivateKey: forge.pki.rsa.PrivateKey,
  projectInformation?: string
): forge.pki.Certificate {
  const certificate = forge.pki.createCertificate();
  finish(certificate, subjectKeyPair.publicKey, 'Test Chain Leaf', 'Test Root CA');
  certificate.setIssuer(issuer.subject.attributes);
  certificate.setExtensions([
    { name: 'keyUsage', critical: true, digitalSignature: true, keyCertSign: false },
    { name: 'extKeyUsage', critical: true, codeSigning: true },
    ...(projectInformation
      ? [{ name: 'expoProjectInformation', id: EXPO_PROJECT_INFORMATION_OID, value: projectInformation }]
      : []),
  ]);
  certificate.sign(issuerPrivateKey, forge.md.sha256.create());
  return certificate;
}

function sign(body: string, privateKey: forge.pki.rsa.PrivateKey): string {
  const digest = forge.md.sha256.create();
  digest.update(Buffer.from(body).toString('binary'));
  return forge.util.encode64(privateKey.sign(digest));
}

const BODY = '{"id":"01a052c4-7b2d-7c0f-b0c0-7378cb13d4d0","runtimeVersion":"3.0.0"}';

let leafKeyPair: forge.pki.rsa.KeyPair;
let rootKeyPair: forge.pki.rsa.KeyPair;
let selfSignedPem: string;
let rootPem: string;
let chainLeafPem: string;
let chainLeafKeyPair: forge.pki.rsa.KeyPair;

beforeAll(() => {
  leafKeyPair = forge.pki.rsa.generateKeyPair({ bits: 2048 });
  rootKeyPair = forge.pki.rsa.generateKeyPair({ bits: 2048 });
  chainLeafKeyPair = leafKeyPair;

  selfSignedPem = forge.pki.certificateToPem(makeSelfSignedLeaf(leafKeyPair));
  const root = makeRootCa(rootKeyPair);
  rootPem = forge.pki.certificateToPem(root);
  chainLeafPem = forge.pki.certificateToPem(
    makeChainLeaf(chainLeafKeyPair, root, rootKeyPair.privateKey, 'project-id-1,@acme/app')
  );
}, 60_000);

function config(overrides: Partial<CodeSigningConfig> = {}): CodeSigningConfig {
  return {
    embeddedCertificatePem: selfSignedPem,
    keyId: 'root',
    algorithm: 'rsa-v1_5-sha256',
    includeManifestResponseCertificateChain: false,
    allowUnsignedManifests: false,
    ...overrides,
  };
}

describe('separateCertificateChain', () => {
  it('splits a concatenated PEM bundle', () => {
    expect(separateCertificateChain(`${chainLeafPem}\n${rootPem}`)).toHaveLength(2);
  });

  it('returns nothing for an empty bundle', () => {
    expect(separateCertificateChain('')).toEqual([]);
  });
});

describe('verifySignature', () => {
  it('accepts a signature made with the embedded certificate', () => {
    const result = verifySignature({
      config: config(),
      signatureHeader: `sig="${sign(BODY, leafKeyPair.privateKey)}"`,
      body: Buffer.from(BODY),
      certificateChainFromResponse: null,
    });
    expect(result.result).toBe('valid');
  });

  it('rejects a signature that does not cover the body', () => {
    const result = verifySignature({
      config: config(),
      signatureHeader: `sig="${sign(BODY, leafKeyPair.privateKey)}"`,
      body: Buffer.from(`${BODY} `), // one byte of drift is enough
      certificateChainFromResponse: null,
    });
    expect(result).toMatchObject({ result: 'invalid', error: 'Incorrect signature' });
  });

  it('rejects a keyid the client is not configured for', () => {
    const result = verifySignature({
      config: config(),
      signatureHeader: `sig="${sign(BODY, leafKeyPair.privateKey)}", keyid="other"`,
      body: Buffer.from(BODY),
      certificateChainFromResponse: null,
    });
    expect(result.result).toBe('invalid');
    expect(result.result === 'invalid' && result.error).toMatch(/keyid=other/);
  });

  it('rejects a missing signature unless unsigned responses are allowed', () => {
    expect(
      verifySignature({ config: config(), signatureHeader: null, body: Buffer.from(BODY), certificateChainFromResponse: null })
    ).toMatchObject({ result: 'invalid' });

    expect(
      verifySignature({
        config: config({ allowUnsignedManifests: true }),
        signatureHeader: null,
        body: Buffer.from(BODY),
        certificateChainFromResponse: null,
      })
    ).toMatchObject({ result: 'skipped' });
  });

  it('skips verification when code signing is not configured', () => {
    expect(
      verifySignature({ config: null, signatureHeader: 'sig="x"', body: Buffer.from(BODY), certificateChainFromResponse: null })
    ).toMatchObject({ result: 'skipped' });
  });

  it('validates against a certificate chain served with the response', () => {
    const result = verifySignature({
      config: config({ embeddedCertificatePem: rootPem, includeManifestResponseCertificateChain: true }),
      signatureHeader: `sig="${sign(BODY, chainLeafKeyPair.privateKey)}"`,
      body: Buffer.from(BODY),
      certificateChainFromResponse: chainLeafPem,
    });

    expect(result.result).toBe('valid');
    expect(result.result === 'valid' && result.expoProjectInformation).toEqual({
      projectId: 'project-id-1',
      scopeKey: '@acme/app',
    });
  });

  it('rejects a chain whose leaf was not signed by the embedded root', () => {
    const strangerRoot = forge.pki.certificateToPem(makeRootCa(leafKeyPair));
    const result = verifySignature({
      config: config({ embeddedCertificatePem: strangerRoot, includeManifestResponseCertificateChain: true }),
      signatureHeader: `sig="${sign(BODY, chainLeafKeyPair.privateKey)}"`,
      body: Buffer.from(BODY),
      certificateChainFromResponse: chainLeafPem,
    });
    expect(result.result).toBe('invalid');
  });
});

describe('validateCertificateChain', () => {
  it('rejects an empty chain', () => {
    expect(() => validateCertificateChain([])).toThrow(/No code signing certificates/);
  });

  it('rejects a leaf that is not a code signing certificate', () => {
    expect(() => validateCertificateChain([rootPem])).toThrow(/not a code signing certificate/);
  });

  it('reads the Expo project information extension', () => {
    const leaf = forge.pki.certificateFromPem(chainLeafPem);
    expect(getExpoProjectInformation(leaf)).toEqual({ projectId: 'project-id-1', scopeKey: '@acme/app' });
    expect(getExpoProjectInformation(forge.pki.certificateFromPem(selfSignedPem))).toBeNull();
  });
});
