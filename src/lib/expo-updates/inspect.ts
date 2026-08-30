import type { CodeSigningConfig } from './codesigning';
import { verifySignature } from './codesigning';
import { fetchFollowingRedirects, headersToObject } from './fetch';
import { getMultipartBoundary, parseMultipartBody, type ParsedPart } from './multipart';
import { buildManifestRequestHeaders, type ManifestRequestConfig } from './request';
import { parseSfvDictionary, type SfvScalar } from './sfv';
import type {
  ExpoDirective,
  ExpoExtensions,
  ExpoManifest,
  ManifestInspectionResult,
  ResponsePart,
} from './types';

const JSON_CONTENT_TYPES = ['application/json', 'application/expo+json'];

/** The raw bytes stay server-side; only the decoded part is sent to the browser. */
function stripRaw(part: ParsedPart): ResponsePart {
  return {
    name: part.name,
    headers: part.headers,
    body: part.body,
    byteLength: part.byteLength,
  };
}

function parseJson<T>(raw: string): { parsed: T | null; parseError: string | null } {
  try {
    return { parsed: JSON.parse(raw) as T, parseError: null };
  } catch (error) {
    return { parsed: null, parseError: (error as Error).message };
  }
}

/**
 * Check the manifest's `metadata` against the `expo-manifest-filters` header.
 * Mirrors `SelectionPolicies.matchesFilters`: filter keys are matched
 * case-insensitively against metadata keys, and a metadata key that is absent
 * always passes.
 */
export function matchesManifestFilters(
  manifest: ExpoManifest | null,
  filters: Record<string, SfvScalar> | null
): { matches: boolean; failedKeys: string[] } {
  if (!filters || !manifest?.metadata) {
    return { matches: true, failedKeys: [] };
  }

  const metadataByLowercaseKey = new Map(
    Object.entries(manifest.metadata).map(([key, value]) => [key.toLowerCase(), value])
  );

  const failedKeys = Object.entries(filters)
    .filter(([key, value]) => metadataByLowercaseKey.has(key) && metadataByLowercaseKey.get(key) !== value)
    .map(([key]) => key);

  return { matches: failedKeys.length === 0, failedKeys };
}

/**
 * Run one manifest request and decode everything the protocol puts in the response.
 * Mirrors `FileDownloader.parseRemoteUpdateResponse`.
 */
export async function inspectManifest(
  requestConfig: ManifestRequestConfig,
  codeSigningConfig: CodeSigningConfig | null
): Promise<ManifestInspectionResult> {
  const requestHeaders = buildManifestRequestHeaders(requestConfig);
  const isV0CompatibilityMode = (requestConfig.protocolVersion ?? '1') === '0';
  const warnings: string[] = [];

  const { response, redirects, finalUrl, durationMs, finalHeaders } = await fetchFollowingRedirects({
    url: requestConfig.url,
    headers: requestHeaders,
  });

  if (redirects.length > 0 && Object.keys(finalHeaders).length !== Object.keys(requestHeaders).length) {
    warnings.push(
      'Credential headers (authorization/cookie) were dropped because a redirect crossed origins.'
    );
  }

  const body = Buffer.from(await response.arrayBuffer());
  const responseHeaders = headersToObject(response.headers);
  const contentType = response.headers.get('content-type');

  const protocolVersionRaw = response.headers.get('expo-protocol-version');
  const protocolVersion = protocolVersionRaw !== null ? Number.parseInt(protocolVersionRaw, 10) : null;
  const manifestFilters = parseSfvDictionary(response.headers.get('expo-manifest-filters'));
  const serverDefinedHeaders = parseSfvDictionary(response.headers.get('expo-server-defined-headers'));

  const result: ManifestInspectionResult = {
    request: { url: requestConfig.url, method: 'GET', headers: requestHeaders },
    redirects,
    response: {
      url: finalUrl,
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
      contentType,
      byteLength: body.length,
      durationMs,
    },
    protocol: {
      protocolVersion: Number.isNaN(protocolVersion) ? null : protocolVersion,
      sfvVersion: response.headers.get('expo-sfv-version'),
      manifestFilters,
      serverDefinedHeaders,
      isNoOp: false,
    },
    parts: null,
    manifest: null,
    extensions: null,
    directive: null,
    certificateChain: null,
    serverError: null,
    warnings,
    rawBody: null,
  };

  if (!response.ok && response.status !== 204) {
    const text = body.toString('utf8');
    result.serverError = {
      contentType,
      body: text,
      json: parseJson<unknown>(text).parsed,
    };
    result.rawBody = text;
    return result;
  }

  // A 204, or an empty body, means "nothing to do" from protocol version 1 onwards.
  if (response.status === 204 || body.length === 0) {
    if (result.protocol.protocolVersion !== null && result.protocol.protocolVersion > 0) {
      result.protocol.isNoOp = true;
    } else {
      warnings.push(
        'Invalid update response: empty body without an expo-protocol-version greater than 0.'
      );
    }
    return result;
  }

  const boundary = getMultipartBoundary(contentType);
  let manifestPart: ParsedPart | null = null;
  let directivePart: ParsedPart | null = null;
  let manifestSignature: string | null = null;
  let directiveSignature: string | null = null;

  if (boundary !== null) {
    let parts: ParsedPart[];
    try {
      parts = parseMultipartBody(body, boundary);
    } catch (error) {
      warnings.push(`Error while reading multipart remote update response: ${(error as Error).message}`);
      result.rawBody = body.toString('utf8');
      return result;
    }

    result.parts = parts.map(stripRaw);

    for (const part of parts) {
      switch (part.name) {
        case 'manifest':
          manifestPart = part;
          manifestSignature = part.headers['expo-signature'] ?? null;
          break;
        case 'extensions': {
          const { parsed, parseError } = parseJson<ExpoExtensions>(part.body);
          if (parseError) {
            warnings.push(`Failed to parse multipart remote update extensions part: ${parseError}`);
          }
          result.extensions = parsed;
          break;
        }
        case 'directive':
          directivePart = part;
          directiveSignature = part.headers['expo-signature'] ?? null;
          break;
        case 'certificate_chain':
          result.certificateChain = part.body;
          break;
      }
    }

    if (parts.length === 0) {
      result.protocol.isNoOp = true;
    }
    if (isV0CompatibilityMode && manifestPart === null) {
      warnings.push(
        'Multipart response missing manifest part. A manifest is required in version 0 of the ' +
          'expo-updates protocol. This may be due to the response being for a different protocol version.'
      );
    }
    if (isV0CompatibilityMode && directivePart !== null) {
      warnings.push('Directive ignored: version 0 compatibility mode does not support directives.');
      directivePart = null;
    }
  } else if (JSON_CONTENT_TYPES.some((type) => contentType?.includes(type))) {
    // Single-part response: the whole body is the manifest and the signature is a response header.
    manifestPart = {
      name: 'manifest',
      headers: responseHeaders,
      body: body.toString('utf8'),
      byteLength: body.length,
      raw: body,
    };
    manifestSignature = response.headers.get('expo-signature');
  } else {
    warnings.push(
      `Unexpected content-type "${contentType ?? '(none)'}": expected multipart/mixed, ` +
        'application/expo+json or application/json.'
    );
    result.rawBody = body.toString('utf8');
    return result;
  }

  if (manifestPart) {
    const { parsed, parseError } = parseJson<ExpoManifest>(manifestPart.body);
    const codeSigning = verifySignature({
      config: codeSigningConfig,
      signatureHeader: manifestSignature,
      body: manifestPart.raw,
      certificateChainFromResponse: result.certificateChain,
    });

    if (codeSigning.result === 'valid' && codeSigning.expoProjectInformation) {
      const extra = parsed?.extra as { eas?: { projectId?: string }; scopeKey?: string } | undefined;
      codeSigning.projectInformationMatches =
        codeSigning.expoProjectInformation.projectId === extra?.eas?.projectId &&
        codeSigning.expoProjectInformation.scopeKey === extra?.scopeKey;
      if (!codeSigning.projectInformationMatches) {
        warnings.push(
          'Code signing certificate project ID or scope key does not match project ID or scope key in response.'
        );
      }
    }

    result.manifest = { raw: manifestPart.body, parsed, parseError, codeSigning };

    const { matches, failedKeys } = matchesManifestFilters(parsed, manifestFilters);
    if (!matches) {
      warnings.push(
        `Manifest filters do not match manifest content for downloaded manifest (${failedKeys.join(', ')}).`
      );
    }
  }

  if (directivePart) {
    const { parsed, parseError } = parseJson<ExpoDirective>(directivePart.body);
    const codeSigning = verifySignature({
      config: codeSigningConfig,
      signatureHeader: directiveSignature,
      body: directivePart.raw,
      certificateChainFromResponse: result.certificateChain,
    });

    if (codeSigning.result === 'valid' && codeSigning.expoProjectInformation) {
      const signingInfo = parsed?.extra?.signingInfo;
      codeSigning.projectInformationMatches =
        codeSigning.expoProjectInformation.projectId === signingInfo?.projectId &&
        codeSigning.expoProjectInformation.scopeKey === signingInfo?.scopeKey;
    }

    result.directive = { raw: directivePart.body, parsed, parseError, codeSigning };
  }

  return result;
}
