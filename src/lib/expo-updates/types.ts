/**
 * Types for the Expo Updates v1 protocol.
 * @see https://docs.expo.dev/technical-specs/expo-updates-1/
 */

export type Platform = 'ios' | 'android';

/** The `Asset` shape from the spec's manifest body. */
export type ExpoAsset = {
  /** Base64URL-encoded SHA-256 hash of the file. */
  hash?: string;
  key: string;
  contentType: string;
  /** Prefixed with a `.`. Omitted for the launch asset. */
  fileExtension?: string;
  url: string;
};

export type ExpoManifest = {
  id: string;
  createdAt: string;
  runtimeVersion: string;
  launchAsset: ExpoAsset;
  assets: ExpoAsset[];
  metadata?: Record<string, string>;
  extra?: Record<string, unknown>;
};

export type ExpoExtensions = {
  /** assetKey -> headers to send with that asset's request. */
  assetRequestHeaders?: Record<string, Record<string, string>>;
  [key: string]: unknown;
};

/** `type` is open-ended in the spec; EAS uses the two below. */
export type ExpoDirective = {
  type: 'noUpdateAvailable' | 'rollBackToEmbedded' | (string & {});
  parameters?: { commitTime?: string; [key: string]: unknown };
  extra?: {
    signingInfo?: { projectId: string; scopeKey: string };
    [key: string]: unknown;
  };
};

/** A single hop in the redirect chain leading to the final response. */
export type RedirectHop = {
  url: string;
  status: number;
  statusText: string;
  location: string | null;
  headers: Record<string, string>;
  durationMs: number;
};

/** One part of a `multipart/mixed` update response. */
export type ResponsePart = {
  /** `name` parameter of the part's content-disposition header. */
  name: string;
  headers: Record<string, string>;
  body: string;
  byteLength: number;
};

export type SignatureHeaderInfo = {
  signature: string;
  keyId: string;
  algorithm: string;
};

export type CodeSigningResult =
  | { result: 'skipped'; reason: string }
  | { result: 'invalid'; error: string; info?: SignatureHeaderInfo }
  | {
      result: 'valid';
      info: SignatureHeaderInfo;
      /** From the leaf certificate's expoProjectInformation X.509 extension, if present. */
      expoProjectInformation: { projectId: string; scopeKey: string } | null;
      /** Subject CN of each certificate, leaf first. */
      chainSubjects: string[];
      /** Whether the certificate's project info matched the manifest/directive. */
      projectInformationMatches: boolean | null;
    };

/** What `POST /api/manifest` sends back. */
export type ManifestInspectionResult = {
  request: {
    url: string;
    method: 'GET';
    headers: Record<string, string>;
  };
  redirects: RedirectHop[];
  response: {
    url: string;
    status: number;
    statusText: string;
    headers: Record<string, string>;
    contentType: string | null;
    byteLength: number;
    durationMs: number;
  };
  /** Decoded common response headers. */
  protocol: {
    protocolVersion: number | null;
    sfvVersion: string | null;
    manifestFilters: Record<string, string | number | boolean> | null;
    serverDefinedHeaders: Record<string, string | number | boolean> | null;
    /** True when protocol >= 1 and the response carries neither manifest nor directive. */
    isNoOp: boolean;
  };
  /** Raw multipart parts, when the response was multipart/mixed. */
  parts: ResponsePart[] | null;
  manifest: {
    raw: string;
    parsed: ExpoManifest | null;
    parseError: string | null;
    codeSigning: CodeSigningResult;
  } | null;
  extensions: ExpoExtensions | null;
  directive: {
    raw: string;
    parsed: ExpoDirective | null;
    parseError: string | null;
    codeSigning: CodeSigningResult;
  } | null;
  certificateChain: string | null;
  /**
   * What the server said when it refused the request. Update servers explain the
   * refusal in the body (a missing channel, an unknown runtime version), which is
   * the part worth reading, so it is kept separate from the status line.
   */
  serverError: {
    contentType: string | null;
    body: string;
    /** The same body parsed, when the server honoured `expo-json-error`. */
    json: unknown | null;
  } | null;
  /** Non-fatal problems worth showing (filter mismatch, missing manifest in v0 mode, …). */
  warnings: string[];
  /** Body as text when the response was neither JSON nor multipart (e.g. an error page). */
  rawBody: string | null;
};

/** What `POST /api/asset` sends back (metadata only; bytes come from `GET /api/asset`). */
export type AssetInspectionResult = {
  key: string;
  url: string;
  request: { headers: Record<string, string> };
  redirects: RedirectHop[];
  response: {
    status: number;
    statusText: string;
    headers: Record<string, string>;
    contentType: string | null;
    contentEncoding: string | null;
    byteLength: number;
    durationMs: number;
  };
  hash: {
    expected: string | null;
    actual: string;
    matches: boolean | null;
  };
  error: string | null;
};
