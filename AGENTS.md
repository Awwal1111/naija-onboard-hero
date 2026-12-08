# Project Architecture Rules

- The login screen owns MFA step-up and protected pages redirect there when a verified authenticator is required; avoid a global MFA rendering gate so public routes and auth redirects remain available.