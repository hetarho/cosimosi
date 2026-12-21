import { Code, ConnectError } from '@connectrpc/connect'
import { ErrorInfoSchema } from '@cosimosi/api-client'

export const ERROR_REASONS = {
  internal: 'INTERNAL',
  unknown: 'UNKNOWN',
  platformUnauthenticated: 'PLATFORM_UNAUTHENTICATED',
  platformAuthVerifierUnavailable: 'PLATFORM_AUTH_VERIFIER_UNAVAILABLE',
  platformAccountWithdrawn: 'PLATFORM_ACCOUNT_WITHDRAWN',
  accountScopeRequired: 'ACCOUNT_SCOPE_REQUIRED',
  accountNotProvisioned: 'ACCOUNT_NOT_PROVISIONED',
  accountSignupRequired: 'ACCOUNT_SIGNUP_REQUIRED',
  accountNicknameInvalid: 'ACCOUNT_NICKNAME_INVALID',
  accountTimezoneInvalid: 'ACCOUNT_TIMEZONE_INVALID',
  accountLocaleInvalid: 'ACCOUNT_LOCALE_INVALID',
  accountInviteLinkUnavailable: 'ACCOUNT_INVITE_LINK_UNAVAILABLE',
  accountMoodColorInvalid: 'ACCOUNT_MOOD_COLOR_INVALID',
  accountNotWithdrawn: 'ACCOUNT_NOT_WITHDRAWN',
  accountRestoreWindowExpired: 'ACCOUNT_RESTORE_WINDOW_EXPIRED',
  adminForbidden: 'ADMIN_FORBIDDEN',
  adminSeedAdminUndemotable: 'ADMIN_SEED_ADMIN_UNDEMOTABLE',
  adminUserIdRequired: 'ADMIN_USER_ID_REQUIRED',
  adminGrantAmountRange: 'ADMIN_GRANT_AMOUNT_RANGE',
  adminGrantIdRequired: 'ADMIN_GRANT_ID_REQUIRED',
  adminGrantIdConflict: 'ADMIN_GRANT_ID_CONFLICT',
  adminUnknownCapability: 'ADMIN_UNKNOWN_CAPABILITY',
  adminProviderRequired: 'ADMIN_PROVIDER_REQUIRED',
  adminProviderKeyRequired: 'ADMIN_PROVIDER_KEY_REQUIRED',
  adminUnknownProvider: 'ADMIN_UNKNOWN_PROVIDER',
  adminProviderCapabilityMismatch: 'ADMIN_PROVIDER_CAPABILITY_MISMATCH',
  adminProviderNotImplemented: 'ADMIN_PROVIDER_NOT_IMPLEMENTED',
  adminProviderKeyMissing: 'ADMIN_PROVIDER_KEY_MISSING',
  adminSecretboxDisabled: 'ADMIN_SECRETBOX_DISABLED',
  adminModelListingUnavailable: 'ADMIN_MODEL_LISTING_UNAVAILABLE',
  adminModelRequired: 'ADMIN_MODEL_REQUIRED',
  adminModelNotCurated: 'ADMIN_MODEL_NOT_CURATED',
  adminUserSearchTooBroad: 'ADMIN_USER_SEARCH_TOO_BROAD',
  memoryDiaryDateInvalid: 'MEMORY_DIARY_DATE_INVALID',
  memoryEncodeInputRequired: 'MEMORY_ENCODE_INPUT_REQUIRED',
  memoryEncodeBodyTooLong: 'MEMORY_ENCODE_BODY_TOO_LONG',
  memoryLaunchInvalidMemories: 'MEMORY_LAUNCH_INVALID_MEMORIES',
  memoryRecallInputRequired: 'MEMORY_RECALL_INPUT_REQUIRED',
  memoryViewSemanticInputRequired: 'MEMORY_VIEW_SEMANTIC_INPUT_REQUIRED',
  memoryProvenanceInputRequired: 'MEMORY_PROVENANCE_INPUT_REQUIRED',
  memoryExportFormatRequired: 'MEMORY_EXPORT_FORMAT_REQUIRED',
  memoryDiaryPageTokenInvalid: 'MEMORY_DIARY_PAGE_TOKEN_INVALID',
  memoryDiarySearchQueryTooShort: 'MEMORY_DIARY_SEARCH_QUERY_TOO_SHORT',
  memoryDiaryMoodFilterInvalid: 'MEMORY_DIARY_MOOD_FILTER_INVALID',
  memoryDiaryDateRangeInvalid: 'MEMORY_DIARY_DATE_RANGE_INVALID',
  memoryDiarySortInvalid: 'MEMORY_DIARY_SORT_INVALID',
  memoryDiaryCountRangeInvalid: 'MEMORY_DIARY_COUNT_RANGE_INVALID',
  memoryReleaseInputRequired: 'MEMORY_RELEASE_INPUT_REQUIRED',
  memoryLetGoInvalidApproved: 'MEMORY_LET_GO_INVALID_APPROVED',
  memoryOperationIdRequired: 'MEMORY_OPERATION_ID_REQUIRED',
  memoryOperationConflict: 'MEMORY_OPERATION_CONFLICT',
  memoryRecallMemoryNotFound: 'MEMORY_RECALL_MEMORY_NOT_FOUND',
  memoryRecallNoLiveMemories: 'MEMORY_RECALL_NO_LIVE_MEMORIES',
  memoryViewSemanticMemoryNotFound: 'MEMORY_VIEW_SEMANTIC_MEMORY_NOT_FOUND',
  memoryViewDiaryNotFound: 'MEMORY_VIEW_DIARY_NOT_FOUND',
  memoryProvenanceMemoryNotFound: 'MEMORY_PROVENANCE_MEMORY_NOT_FOUND',
  memoryReleaseMemoryNotFound: 'MEMORY_RELEASE_MEMORY_NOT_FOUND',
  memoryReleaseNoLiveMemories: 'MEMORY_RELEASE_NO_LIVE_MEMORIES',
  memoryRestoreNotReleased: 'MEMORY_RESTORE_NOT_RELEASED',
  memoryRecallSourceChanged: 'MEMORY_RECALL_SOURCE_CHANGED',
  memoryRecallMemoryUnavailable: 'MEMORY_RECALL_MEMORY_UNAVAILABLE',
  memoryViewSemanticStageNotRisen: 'MEMORY_VIEW_SEMANTIC_STAGE_NOT_RISEN',
  memoryReleaseMemoryUnavailable: 'MEMORY_RELEASE_MEMORY_UNAVAILABLE',
  memoryAlreadyReleased: 'MEMORY_ALREADY_RELEASED',
  memoryRestoreWindowExpired: 'MEMORY_RESTORE_WINDOW_EXPIRED',
  memorySyncConsentRequired: 'MEMORY_SYNC_CONSENT_REQUIRED',
  memoryInsufficientTwinkle: 'MEMORY_INSUFFICIENT_TWINKLE',
  memoryEncodeRetryExhausted: 'MEMORY_ENCODE_RETRY_EXHAUSTED',
  memoryAiCallCapReached: 'MEMORY_AI_CALL_CAP_REACHED',
  memoryScopeRequired: 'MEMORY_SCOPE_REQUIRED',
  twinkleInviteInputRequired: 'TWINKLE_INVITE_INPUT_REQUIRED',
  twinkleQuoteInputRequired: 'TWINKLE_QUOTE_INPUT_REQUIRED',
  twinkleQuoteTargetNotFound: 'TWINKLE_QUOTE_TARGET_NOT_FOUND',
  twinkleInsufficient: 'TWINKLE_INSUFFICIENT',
  twinkleInviteResolutionUnavailable: 'TWINKLE_INVITE_RESOLUTION_UNAVAILABLE',
  twinkleInviteBeneficiaryMismatch: 'TWINKLE_INVITE_BENEFICIARY_MISMATCH',
  twinkleInviteNotEligible: 'TWINKLE_INVITE_NOT_ELIGIBLE',
  twinkleInviteGrantConflict: 'TWINKLE_INVITE_GRANT_CONFLICT',
  twinkleQuoteTargetUnavailable: 'TWINKLE_QUOTE_TARGET_UNAVAILABLE',
  twinkleLedgerCursorInvalid: 'TWINKLE_LEDGER_CURSOR_INVALID',
  twinkleScopeRequired: 'TWINKLE_SCOPE_REQUIRED',
  // The decoration save's own refusals. storeInsufficientTwinkle is deliberately NOT
  // twinkleInsufficient: this one means the WHOLE save was refused, and it carries the ornament the
  // balance ran out on in its metadata.
  storeInsufficientTwinkle: 'STORE_INSUFFICIENT_TWINKLE',
  storeOrnamentUnknown: 'STORE_ORNAMENT_UNKNOWN',
  storeOrnamentNotPurchasable: 'STORE_ORNAMENT_NOT_PURCHASABLE',
  storeScopeRequired: 'STORE_SCOPE_REQUIRED',
  // The achievement refusals. achievementRewardUnavailable is a granter refusal AFTER the claim was
  // recorded: the claim stands and the next attempt replays it, so its copy must not read as a lost
  // reward.
  achievementScopeRequired: 'ACHIEVEMENT_SCOPE_REQUIRED',
  achievementInputRequired: 'ACHIEVEMENT_INPUT_REQUIRED',
  achievementNotFound: 'ACHIEVEMENT_NOT_FOUND',
  achievementNotAchieved: 'ACHIEVEMENT_NOT_ACHIEVED',
  achievementRewardUnavailable: 'ACHIEVEMENT_REWARD_UNAVAILABLE',
} as const

export type ErrorReason = (typeof ERROR_REASONS)[keyof typeof ERROR_REASONS]

export interface AppError {
  connectCode: Code
  reason: string
  domain: string
  requestId: string
  metadata: Readonly<Record<string, string>>
  debugDetail: string
  retriable: boolean
}

// What the user can DO about an error, not what went wrong. `earn` replaced `charge` when payment
// left the product: a shortfall opens an explanation of how stardust gathers, never a purchase — the
// recovery a user actually has ([G3]).
export type ErrorRecovery = 'sync-consent' | 'earn' | 'none'

export function toAppError(error: unknown): AppError {
  if (isAppError(error)) return error
  if (!(error instanceof ConnectError)) {
    return {
      connectCode: Code.Unknown,
      reason: ERROR_REASONS.unknown,
      domain: '',
      requestId: '',
      metadata: {},
      debugDetail: '',
      retriable: isRetriableCode(Code.Unknown),
    }
  }

  const detail = error.findDetails(ErrorInfoSchema)[0]
  const fallback = fallbackReason(error.code)
  return {
    connectCode: error.code,
    reason: detail?.reason || fallback.reason,
    domain: detail?.domain || fallback.domain,
    requestId: detail?.requestId ?? '',
    metadata: { ...(detail?.metadata ?? {}) },
    debugDetail: detail?.debugDetail ?? '',
    retriable: isRetriableCode(error.code),
  }
}

export function isReason(error: unknown, reason: ErrorReason): boolean {
  return toAppError(error).reason === reason
}

export function classifyErrorRecovery(error: unknown, syncConsentGiven = false): ErrorRecovery {
  if (!syncConsentGiven && isReason(error, ERROR_REASONS.memorySyncConsentRequired)) {
    return 'sync-consent'
  }
  if (
    isReason(error, ERROR_REASONS.memoryInsufficientTwinkle) ||
    isReason(error, ERROR_REASONS.twinkleInsufficient)
  ) {
    return 'earn'
  }
  return 'none'
}

export function isRetriableCode(code: Code): boolean {
  switch (code) {
    case Code.Unknown:
    case Code.DeadlineExceeded:
    case Code.ResourceExhausted:
    case Code.Aborted:
    case Code.Internal:
    case Code.Unavailable:
      return true
    case Code.Canceled:
    case Code.InvalidArgument:
    case Code.NotFound:
    case Code.AlreadyExists:
    case Code.PermissionDenied:
    case Code.FailedPrecondition:
    case Code.OutOfRange:
    case Code.Unimplemented:
    case Code.DataLoss:
    case Code.Unauthenticated:
      return false
  }
}

function isAppError(value: unknown): value is AppError {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Partial<AppError>
  return (
    typeof candidate.connectCode === 'number' &&
    typeof candidate.reason === 'string' &&
    typeof candidate.domain === 'string' &&
    typeof candidate.requestId === 'string' &&
    typeof candidate.metadata === 'object' &&
    candidate.metadata !== null &&
    typeof candidate.debugDetail === 'string' &&
    typeof candidate.retriable === 'boolean'
  )
}

function fallbackReason(code: Code): { reason: string; domain: string } {
  if (code === Code.Internal) {
    return { reason: ERROR_REASONS.internal, domain: 'platform' }
  }
  if (code === Code.Unknown) {
    return { reason: ERROR_REASONS.unknown, domain: 'platform' }
  }
  return {
    reason: `PLATFORM_${codeName(code)}`,
    domain: 'platform',
  }
}

function codeName(code: Code): string {
  switch (code) {
    case Code.Canceled:
      return 'CANCELED'
    case Code.Unknown:
      return 'UNKNOWN'
    case Code.InvalidArgument:
      return 'INVALID_ARGUMENT'
    case Code.DeadlineExceeded:
      return 'DEADLINE_EXCEEDED'
    case Code.NotFound:
      return 'NOT_FOUND'
    case Code.AlreadyExists:
      return 'ALREADY_EXISTS'
    case Code.PermissionDenied:
      return 'PERMISSION_DENIED'
    case Code.ResourceExhausted:
      return 'RESOURCE_EXHAUSTED'
    case Code.FailedPrecondition:
      return 'FAILED_PRECONDITION'
    case Code.Aborted:
      return 'ABORTED'
    case Code.OutOfRange:
      return 'OUT_OF_RANGE'
    case Code.Unimplemented:
      return 'UNIMPLEMENTED'
    case Code.Internal:
      return 'INTERNAL'
    case Code.Unavailable:
      return 'UNAVAILABLE'
    case Code.DataLoss:
      return 'DATA_LOSS'
    case Code.Unauthenticated:
      return 'UNAUTHENTICATED'
  }
}
