package admin

import "errors"

var (
	// ErrStoreRequired etc. are composition faults — a missing dependency at construction.
	ErrStoreRequired     = errors.New("admin service requires a persistence store")
	ErrDirectoryRequired = errors.New("admin service requires an account directory")
	ErrStardustRequired  = errors.New("admin service requires a stardust granter")
	ErrMemoryStats       = errors.New("admin service requires a memory stats reader")
	ErrUsageRequired     = errors.New("admin service requires an AI usage reader")
	ErrJobsRequired      = errors.New("admin service requires a job health reader")
	ErrCipherRequired    = errors.New("admin service requires an API-key cipher")
	ErrCatalogRequired   = errors.New("admin service requires an AI provider catalog")
	ErrModelsRequired    = errors.New("admin service requires an AI model catalog")
	ErrEnvConfigRequired = errors.New("admin service requires the environment AI config reader")

	// ErrUserIDRequired rejects an admin action with no target user id.
	ErrUserIDRequired = errors.New("admin action requires a target user id")
	// ErrSeedAdminUndemotable refuses a RevokeAdmin against an env-seed admin — the
	// ADMIN_USER_IDS set is the trust anchor and can only change via env + redeploy.
	ErrSeedAdminUndemotable = errors.New("seed admin cannot be demoted from the console")
	// ErrGrantAmountRange rejects a grant outside (0, twinkle.admin_grant_max].
	ErrGrantAmountRange = errors.New("stardust grant amount is out of range")
	// ErrGrantIDRequired rejects a grant without a client idempotency id.
	ErrGrantIDRequired = errors.New("stardust grant requires a grant id")
	// ErrGrantIDConflict refuses a grant id already recorded for a different target/amount —
	// the id is the idempotency key of ONE logical grant, never reusable across grants.
	ErrGrantIDConflict = errors.New("stardust grant id was already used for a different grant")
	// ErrUnknownCapability rejects an AI capability outside {llm, embedding}.
	ErrUnknownCapability = errors.New("unknown AI capability")
	// ErrProviderRequired rejects a request with no provider.
	ErrProviderRequired = errors.New("AI config requires a provider")
	// ErrProviderKeyRequired rejects a SetProviderKey with no key.
	ErrProviderKeyRequired = errors.New("provider key requires an API key")
	// ErrUnknownProvider rejects a provider outside the catalog's slots.
	ErrUnknownProvider = errors.New("unknown AI provider slot")
	// ErrProviderNotImplemented rejects selecting a provider whose adapter is not built yet.
	ErrProviderNotImplemented = errors.New("AI provider is not implemented yet")
	// ErrProviderCapabilityMismatch rejects selecting a provider for a capability it does not offer.
	ErrProviderCapabilityMismatch = errors.New("AI provider does not support this capability")
	// ErrProviderKeyMissing rejects selecting a provider that has no stored API key.
	ErrProviderKeyMissing = errors.New("AI provider has no API key configured")
	// ErrModelListingUnavailable reports that the vendor's live model listing could not be
	// fetched (vendor outage, rejected key, unusable stored key). Under the curated policy it
	// blocks a new save (the current selection stays); under the advisory policy the console
	// degrades to manual model entry.
	ErrModelListingUnavailable = errors.New("AI provider model listing is unavailable")
	// ErrModelRequired rejects a curated-capability save with no model: there is no default.
	ErrModelRequired = errors.New("AI config requires a model")
	// ErrModelNotCurated rejects a curated-capability save whose model is not in the current
	// listing, an empty listing included. Whether a model is curated depends on the live listing,
	// not on the argument alone, so the console refetches on it (ADMIN-19).
	ErrModelNotCurated = errors.New("AI model is not in the current curated listing")
	// ErrUserSearchTooBroad reports that the account directory could not resolve a searched page
	// within its scan bound. The list is refused rather than shortened: a user list that silently
	// drops later matches reads as proof an account does not exist.
	ErrUserSearchTooBroad = errors.New("account directory search exceeded its scan bound")
)
