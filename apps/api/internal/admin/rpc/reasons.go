package rpc

const (
	reasonForbidden                  = "ADMIN_FORBIDDEN"
	reasonSeedAdminUndemotable       = "ADMIN_SEED_ADMIN_UNDEMOTABLE"
	reasonUserIDRequired             = "ADMIN_USER_ID_REQUIRED"
	reasonGrantAmountRange           = "ADMIN_GRANT_AMOUNT_RANGE"
	reasonGrantIDRequired            = "ADMIN_GRANT_ID_REQUIRED"
	reasonGrantIDConflict            = "ADMIN_GRANT_ID_CONFLICT"
	reasonUnknownCapability          = "ADMIN_UNKNOWN_CAPABILITY"
	reasonProviderRequired           = "ADMIN_PROVIDER_REQUIRED"
	reasonProviderKeyRequired        = "ADMIN_PROVIDER_KEY_REQUIRED"
	reasonUnknownProvider            = "ADMIN_UNKNOWN_PROVIDER"
	reasonProviderCapabilityMismatch = "ADMIN_PROVIDER_CAPABILITY_MISMATCH"
	reasonProviderNotImplemented     = "ADMIN_PROVIDER_NOT_IMPLEMENTED"
	reasonProviderKeyMissing         = "ADMIN_PROVIDER_KEY_MISSING"
	reasonModelListingUnavailable    = "ADMIN_MODEL_LISTING_UNAVAILABLE"
	reasonModelRequired              = "ADMIN_MODEL_REQUIRED"
	reasonModelNotCurated            = "ADMIN_MODEL_NOT_CURATED"
	reasonUserSearchTooBroad         = "ADMIN_USER_SEARCH_TOO_BROAD"
	reasonSecretboxDisabled          = "ADMIN_SECRETBOX_DISABLED"
)
