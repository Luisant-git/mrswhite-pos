import { ConfigService } from '@nestjs/config';

/**
 * Resolves the configured UPLOAD_URL into an absolute base URL without a trailing slash.
 * Ensures a URL scheme is present so browsers never interpret it as a relative path.
 */
export function resolveUploadBaseUrl(configService: ConfigService): string {
  const configured = configService.get<string>('UPLOAD_URL')?.trim();
  const port = configService.get<number | string>('PORT') || 3000;
  const raw = configured || `http://localhost:${port}/uploads`;
  const trimmed = raw.replace(/\/+$/, '');

  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    return trimmed;
  }

  const protocol = /^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(trimmed) ? 'http://' : 'https://';
  return `${protocol}${trimmed}`;
}
