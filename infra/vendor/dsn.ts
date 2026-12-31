// Generated from Toolkit packages/node-ts/src/dsn.ts sha256=0f90988297098e4ad4ef1235cd29f42d30e114c5bc289c4a1ad1f467c269a16f
/*
파일명: dsn.ts
경로: packages/node-ts/src/dsn.ts
목적: 앱이 선택한 PostgreSQL 접속 정보로 URL을 생성함
작성자: AI전략팀
작성일: 2026-12-22
수정일: 2026-12-22
*/
import { isIPv4, isIPv6 } from "node:net";

const sslModes = ["disable", "prefer", "require", "verify-ca", "verify-full"] as const;

export interface PostgresConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  schema?: string;
  sslmode?: (typeof sslModes)[number];
}

function postgresHost(host: string): string {
  if (typeof host !== "string" || !host || host.includes("%")) {
    throw new TypeError("Invalid PostgreSQL host.");
  }
  const address = host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
  if (isIPv6(address)) return `[${address}]`;
  if (isIPv4(host)) return host;
  const domain = host.endsWith(".") ? host.slice(0, -1) : host;
  if (domain.length > 253 || /^[\d.]+$/.test(domain) ||
      domain.split(".").some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))) {
    throw new TypeError("Invalid PostgreSQL host.");
  }
  return host;
}

/** 환경변수와 네트워크에 접근하지 않음. 반환값에 비밀번호가 포함되므로 로그에 남기지 않음. */
export function toPostgresUrl(config: PostgresConfig): string {
  const { port, user, password, database, schema, sslmode } = config;
  const host = postgresHost(config.host);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RangeError("Invalid PostgreSQL port.");
  }
  if ([user, password, database].some((value) => typeof value !== "string") ||
      (schema !== undefined && typeof schema !== "string") ||
      (sslmode !== undefined && !sslModes.includes(sslmode))) {
    throw new TypeError("Invalid PostgreSQL configuration.");
  }
  const params: string[] = [];
  if (schema) params.push(`schema=${encodeURIComponent(schema)}`);
  if (sslmode) params.push(`sslmode=${encodeURIComponent(sslmode)}`);
  const query = params.length ? `?${params.join("&")}` : "";
  const credentials = `${encodeURIComponent(user)}:${encodeURIComponent(password)}`;
  return `postgresql://${credentials}@${host}:${port}/${encodeURIComponent(database)}${query}`;
}
