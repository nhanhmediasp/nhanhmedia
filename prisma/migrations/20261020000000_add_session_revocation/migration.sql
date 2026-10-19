-- Revoke issued JWTs: tokens with iat before this timestamp are rejected by the proxy.
ALTER TABLE "users" ADD COLUMN "sessions_valid_after" TIMESTAMP(3);
