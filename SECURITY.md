# Security Policy

## Reporting a vulnerability

Please report security issues privately through GitHub Security Advisories for this repository. Do not open a public issue for a vulnerability, and never include a real personal access token in a report.

## Token handling

Heracles stores personal access tokens only in platform secure storage and sends them only to `api.github.com` over HTTPS. Tokens must never appear in logs, crash reports, analytics, URLs, screenshots, issues, or test fixtures. Any report or contribution containing a real token will be treated as a credential leak: revoke the token immediately in your GitHub settings.
