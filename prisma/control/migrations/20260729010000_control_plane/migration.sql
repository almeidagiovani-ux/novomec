PRAGMA foreign_keys=ON;

CREATE TABLE "users" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "username" TEXT,
  "email" TEXT NOT NULL,
  "emailNormalized" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "passwordHash" TEXT,
  "passwordAlgorithm" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "platformRole" TEXT,
  "emailVerifiedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");
CREATE UNIQUE INDEX "users_emailNormalized_key" ON "users"("emailNormalized");

CREATE TABLE "tenants" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "billingExempt" BOOLEAN NOT NULL DEFAULT false,
  "provisionedAt" DATETIME,
  "suspendedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "tenants_slug_key" ON "tenants"("slug");
CREATE UNIQUE INDEX "tenants_storageKey_key" ON "tenants"("storageKey");

CREATE TABLE "tenant_memberships" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tenantId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tenant_memberships_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "tenant_memberships_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "tenant_memberships_tenantId_userId_key" ON "tenant_memberships"("tenantId", "userId");
CREATE INDEX "tenant_memberships_userId_idx" ON "tenant_memberships"("userId");

CREATE TABLE "sessions" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "activeTenantId" TEXT,
  "membershipId" TEXT,
  "expiresAt" DATETIME NOT NULL,
  "absoluteExpiresAt" DATETIME NOT NULL,
  "lastSeenAt" DATETIME NOT NULL,
  "revokedAt" DATETIME,
  "ipHash" TEXT,
  "userAgent" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "sessions_activeTenantId_fkey" FOREIGN KEY ("activeTenantId") REFERENCES "tenants"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "sessions_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "tenant_memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "sessions_tokenHash_key" ON "sessions"("tokenHash");
CREATE INDEX "sessions_userId_expiresAt_idx" ON "sessions"("userId", "expiresAt");
CREATE INDEX "sessions_activeTenantId_idx" ON "sessions"("activeTenantId");

CREATE TABLE "registration_intents" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "companyName" TEXT NOT NULL,
  "ownerName" TEXT NOT NULL,
  "emailNormalized" TEXT NOT NULL,
  "phoneNormalized" TEXT,
  "documentEncrypted" TEXT,
  "source" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "termsAcceptedAt" DATETIME NOT NULL,
  "privacyAcceptedAt" DATETIME NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" DATETIME NOT NULL,
  "verifiedAt" DATETIME,
  "completedAt" DATETIME,
  "tenantId" TEXT,
  "userId" TEXT,
  "ipHash" TEXT,
  "userAgentSummary" TEXT
);
CREATE INDEX "registration_intents_emailNormalized_status_idx" ON "registration_intents"("emailNormalized", "status");
CREATE INDEX "registration_intents_expiresAt_idx" ON "registration_intents"("expiresAt");

CREATE TABLE "activation_challenges" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "registrationId" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "codeSalt" TEXT NOT NULL,
  "linkTokenHash" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "expiresAt" DATETIME NOT NULL,
  "consumedAt" DATETIME,
  "invalidatedAt" DATETIME,
  "lastSentAt" DATETIME NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "activation_challenges_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "registration_intents"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "activation_challenges_linkTokenHash_key" ON "activation_challenges"("linkTokenHash");
CREATE INDEX "activation_challenges_registrationId_expiresAt_idx" ON "activation_challenges"("registrationId", "expiresAt");

CREATE TABLE "password_challenges" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" DATETIME NOT NULL,
  "consumedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "password_challenges_tokenHash_key" ON "password_challenges"("tokenHash");
CREATE INDEX "password_challenges_userId_expiresAt_idx" ON "password_challenges"("userId", "expiresAt");

CREATE TABLE "billing_accounts" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tenantId" TEXT NOT NULL,
  "stripeCustomerId" TEXT,
  "stripeSubscriptionId" TEXT,
  "stripeProductId" TEXT,
  "stripePriceId" TEXT,
  "stripeSubscriptionStatus" TEXT,
  "billingStatus" TEXT NOT NULL DEFAULT 'NOT_STARTED',
  "currentPeriodStart" DATETIME,
  "currentPeriodEnd" DATETIME,
  "accessUntil" DATETIME,
  "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
  "canceledAt" DATETIME,
  "lastInvoiceId" TEXT,
  "lastPaidInvoiceId" TEXT,
  "lastPaymentFailedAt" DATETIME,
  "lastWebhookAt" DATETIME,
  "reconciliationRequired" BOOLEAN NOT NULL DEFAULT false,
  "lastStripeEventCreatedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "billing_accounts_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "billing_accounts_tenantId_key" ON "billing_accounts"("tenantId");
CREATE UNIQUE INDEX "billing_accounts_stripeCustomerId_key" ON "billing_accounts"("stripeCustomerId");
CREATE UNIQUE INDEX "billing_accounts_stripeSubscriptionId_key" ON "billing_accounts"("stripeSubscriptionId");

CREATE TABLE "stripe_webhook_events" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "stripeEventId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "stripeObjectId" TEXT,
  "stripeCustomerId" TEXT,
  "tenantId" TEXT,
  "status" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "eventCreatedAt" DATETIME,
  "receivedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processingStartedAt" DATETIME,
  "processedAt" DATETIME,
  "lastErrorCode" TEXT,
  "lastErrorMessage" TEXT
);
CREATE UNIQUE INDEX "stripe_webhook_events_stripeEventId_key" ON "stripe_webhook_events"("stripeEventId");
CREATE INDEX "stripe_webhook_events_status_receivedAt_idx" ON "stripe_webhook_events"("status", "receivedAt");
CREATE INDEX "stripe_webhook_events_stripeCustomerId_idx" ON "stripe_webhook_events"("stripeCustomerId");

CREATE TABLE "audit_logs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tenantId" TEXT,
  "actorUserId" TEXT,
  "action" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT,
  "metadataJson" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "audit_logs_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "audit_logs_tenantId_createdAt_idx" ON "audit_logs"("tenantId", "createdAt");

CREATE TABLE "email_outbox" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "template" TEXT NOT NULL,
  "recipientMasked" TEXT NOT NULL,
  "recipientEncrypted" TEXT,
  "subject" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lastErrorCode" TEXT,
  "fileName" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sentAt" DATETIME
);
CREATE INDEX "email_outbox_status_createdAt_idx" ON "email_outbox"("status", "createdAt");

CREATE TABLE "rate_limit_buckets" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "keyHash" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  "windowStart" DATETIME NOT NULL,
  "blockedUntil" DATETIME,
  "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "rate_limit_buckets_keyHash_key" ON "rate_limit_buckets"("keyHash");
CREATE INDEX "rate_limit_buckets_action_windowStart_idx" ON "rate_limit_buckets"("action", "windowStart");

CREATE TABLE "checkout_attempts" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tenantId" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "stripeSessionId" TEXT,
  "stripeSessionUrl" TEXT,
  "status" TEXT NOT NULL,
  "expiresAt" DATETIME,
  "lastErrorCode" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "checkout_attempts_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "checkout_attempts_idempotencyKey_key" ON "checkout_attempts"("idempotencyKey");
CREATE UNIQUE INDEX "checkout_attempts_stripeSessionId_key" ON "checkout_attempts"("stripeSessionId");
CREATE INDEX "checkout_attempts_tenantId_status_idx" ON "checkout_attempts"("tenantId", "status");

CREATE TABLE "portal_attempts" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tenantId" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "portal_attempts_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "portal_attempts_idempotencyKey_key" ON "portal_attempts"("idempotencyKey");
CREATE INDEX "portal_attempts_tenantId_createdAt_idx" ON "portal_attempts"("tenantId", "createdAt");

CREATE TABLE "public_resource_tokens" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tenantId" TEXT NOT NULL,
  "resourceType" TEXT NOT NULL,
  "resourceId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" DATETIME NOT NULL,
  "revokedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "public_resource_tokens_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "public_resource_tokens_tokenHash_key" ON "public_resource_tokens"("tokenHash");
CREATE INDEX "public_resource_tokens_tenantId_resourceType_resourceId_idx" ON "public_resource_tokens"("tenantId", "resourceType", "resourceId");

CREATE TABLE "tenant_schema_versions" (
  "tenantId" TEXT NOT NULL PRIMARY KEY,
  "version" TEXT NOT NULL,
  "migratedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastError" TEXT
);
