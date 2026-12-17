CREATE TABLE revoked_tokens (
    token_id VARCHAR(120) PRIMARY KEY,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_revoked_tokens_expiry ON revoked_tokens(expires_at);

CREATE TABLE password_reset_tokens (
    token_hash VARCHAR(128) PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES app_users(user_id),
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_password_reset_user ON password_reset_tokens(user_id, expires_at);
