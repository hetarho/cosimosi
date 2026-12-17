// Code generated from spec/values.yaml - DO NOT EDIT. Run `pnpm gen:values`.
package values

// client_cache
const (
	ClientCacheDefaultStaleMs    = 30000
	ClientCacheDefaultGcMs       = 300000
	ClientCacheDefaultRetryCount = 1
)

// errors
const (
	ErrorsToastAutoDismissMs = 6000
)

// auth_session
const (
	AuthSessionAccessTokenRefreshSkewMs = 60000
)

// supabase_auth
const (
	SupabaseAuthJwksCacheTtlMs            = 600000
	SupabaseAuthJwksMissRefreshIntervalMs = 60000
)

// account
const (
	AccountNicknameMinLength               = 2
	AccountNicknameMaxLength               = 24
	AccountInviteLinkTtlDays               = 7
	AccountWithdrawalRetentionDays         = 30
	AccountWithdrawalStatusCacheTtlMs      = 5000
	AccountWithdrawalStatusCacheMaxEntries = 4096
)

// rendering
const (
	RenderingActiveSkin                    = "emotion"
	RenderingMaxPixelRatio                 = 2
	RenderingAdaptiveDprWindowSeconds      = 1.5
	RenderingAdaptiveDprDownFps            = 45
	RenderingAdaptiveDprUpFps              = 57
	RenderingAdaptiveDprStep               = 0.25
	RenderingAdaptiveDprMaxFlipflops       = 2
	RenderingCoordinatePublicationEpsilon  = 0.002
	RenderingToneMapping                   = "neutral"
	RenderingToneMappingExposure           = 1
	RenderingEmotionSkyExposure            = 0.62
	RenderingStarSizeMin                   = 0.7
	RenderingStarSizeMax                   = 2.4
	RenderingStarBrightnessMin             = 0.15
	RenderingStarBrightnessMax             = 1
	RenderingFilamentWidthMin              = 0.04
	RenderingFilamentWidthMax              = 0.35
	RenderingFilamentBrightnessMin         = 0.12
	RenderingFilamentBrightnessMax         = 0.85
	RenderingCellStarPointSize             = 0.26
	RenderingStarShapeTriangleBudget       = 5120
	RenderingStarFieldCount                = 2600
	RenderingStarFieldCountMobile          = 1000
	RenderingStarFieldRadius               = 520
	RenderingStarFieldRadiusMobile         = 520
	RenderingStarFieldMoteDetail           = 0
	RenderingLatentStarCount               = 1800
	RenderingLatentStarCountMobile         = 700
	RenderingLatentStarSegments            = 6
	RenderingLatentStarSegmentsMobile      = 4
	RenderingLatentFieldRadius             = 56
	RenderingLatentWebMoteSpacing          = 1.1
	RenderingLatentWebMoteSpacingMobile    = 2.2
	RenderingLatentWebKnotMotes            = 7
	RenderingLatentWebKnotMotesMobile      = 4
	RenderingLatentWebStrandSegments       = 6
	RenderingLatentWebStrandSegmentsMobile = 3
	RenderingLatentWebReach                = 300
	RenderingLatentWebReachMobile          = 220
	RenderingLatentWebMaxLights            = 192
	RenderingLatentStarSize                = 0.12
	RenderingAwakenCapacity                = 32
	RenderingAwakenDurationS               = 1.1
	RenderingAwakenPeakSize                = 0.9
	RenderingAwakenMaxStepS                = 0.05
	RenderingSpotlightHoldS                = 4.5
	RenderingSpotlightFadeLambda           = 3.4
	RenderingSpotlightSceneDim             = 0.22
	RenderingSpotlightStarLift             = 4
	RenderingGistStarSizeMin               = 0.55
	RenderingGistStarSizeMax               = 1.8
	RenderingGistStarDiffuse               = 0.55
	RenderingGistRiseLayerFog              = 0.35
)

var (
	RenderingEmotionSkyOpacity = map[string]float64{
		"grainient":       0.74,
		"grainstorm":      0.82,
		"iridescence":     0.76,
		"soft_aurora":     0.86,
		"liquid_ether":    0.74,
		"prismatic_burst": 0.9,
		"plasma_wave":     0.92,
		"ferrofluid":      0.92,
		"floating_lines":  0.88,
		"evil_eye":        0.92,
		"lightfall":       0.92,
		"pixel_blast":     0.94,
	}
	RenderingEmotionSkyHeadroom = map[string]float64{
		"grainient":       0.72,
		"grainstorm":      0.66,
		"iridescence":     0.7,
		"soft_aurora":     0.58,
		"liquid_ether":    0.7,
		"prismatic_burst": 0.8,
		"plasma_wave":     0.82,
		"ferrofluid":      0.68,
		"floating_lines":  0.84,
		"evil_eye":        0.8,
		"lightfall":       0.84,
		"pixel_blast":     0.88,
	}
)

// ui
const (
	UiSheetBreakpointRem         = 48
	UiSheetDialogDismissPx       = 96
	UiSheetResizeDismissPx       = 72
	UiSheetFlickPx               = 24
	UiSheetFlickVelocityPxPerMs  = 0.5
	UiSheetSettleMs              = 200
	UiSheetTallestViewportRatio  = 0.7
	UiSheetShortestViewportRatio = 0.3
	UiSheetTapPx                 = 6
)

// nebula
const (
	NebulaBleedRadiusCoefficient = 6
	NebulaMinBleedRadius         = 2
	NebulaFalloffExponent        = 4.5
	NebulaMaxContributors        = 96
	NebulaFieldResolutionWeb     = 24
	NebulaFieldResolutionMobile  = 10
	NebulaBaseIntensity          = 0.42
)

// ai
const (
	AiEmbeddingDim             = 1024
	AiPerCallTokenCap          = 7000
	AiDailyCallCap             = 200
	AiAdapterCacheMaxEntries   = 1024
	AiJobMaxAttempts           = 5
	AiJobBackoffBaseMs         = 60000
	AiJobLeaseMs               = 300000
	AiJobMaxClaims             = 20
	AiJobTerminalRetentionDays = 30
)

// worker
const (
	WorkerCleanupIntervalS = 3600
	WorkerCleanupBatchSize = 100
)

// emotion
const (
	EmotionArousalStrengthMin = 0.35
	EmotionArousalStrengthMax = 0.75
	EmotionDefaultIntensity   = 0.7
)

var (
	EmotionMoodValence = map[string]float64{
		"joy":        0.82,
		"calm":       0.62,
		"sad":        -0.78,
		"anger":      -0.76,
		"fear":       -0.82,
		"love":       0.9,
		"neutral":    0,
		"excitement": 0.78,
		"gratitude":  0.76,
		"relief":     0.68,
		"stress":     -0.7,
		"tired":      -0.55,
		"emptiness":  -0.68,
	}
	EmotionMoodArousal = map[string]float64{
		"joy":        0.72,
		"calm":       0.22,
		"sad":        0.28,
		"anger":      0.86,
		"fear":       0.88,
		"love":       0.66,
		"neutral":    0.5,
		"excitement": 0.9,
		"gratitude":  0.38,
		"relief":     0.3,
		"stress":     0.78,
		"tired":      0.18,
		"emptiness":  0.16,
	}
)

// palette
const (
	PaletteAxisWarnValenceThreshold = 0.6
	PaletteRecommendationCount      = 5
	PalettePopularPresetCount       = 3
	PaletteHueBucketDegrees         = 30
	PaletteNearNeutralChromaMax     = 0.04
	PaletteSimilarDeltaEMin         = 0.05
	PaletteGlareLuminanceMax        = 0.55
	PaletteDimLuminanceMin          = 0.21
	PaletteOnboardingFieldRadius    = 18
)

// encode
const (
	EncodeMinMemories                     = 2
	EncodeMaxMemories                     = 5
	EncodeMinMemoriesAccepted             = 1
	EncodeUnderCountNudges                = 1
	EncodeMinSemanticNeurons              = 1
	EncodeMaxReviseRetries                = 3
	EncodeMaxOutputTokens                 = 6000
	EncodeSourceTextMinCoverage           = 0.9
	EncodeSourceTextMaxRepairedRatio      = 0.1
	EncodeSourceTextMaxRepairEditDistance = 3
	EncodeDedupSimilarityThreshold        = 0.85
	EncodeDedupTopK                       = 8
	EncodeDedupBodyMatchLimit             = 32
	EncodeActivationWeight                = 1
)

// synapse
const (
	SynapsePotentiationRate    = 0.2
	SynapseStrengthCap         = 1
	SynapseInitialSameMemory   = 0.32
	SynapseInitialSharedNeuron = 0.2
	SynapseInitialTemporal     = 0.08
	SynapseStrengthDecayPerDay = 0.015
	SynapseTemporalWindowDays  = 3
	SynapseTemporalBonus       = 0.1
)

// semantic
const (
	SemanticGistUnitsPerStage = 10
)

// reconsolidation
const (
	ReconsolidationRecallStrengthGain     = 0.15
	ReconsolidationNeighborSlowDays       = -2
	ReconsolidationNeighborSpeedDays      = 3
	ReconsolidationNeighborSpeedThreshold = 2
)

// consolidation
const (
	ConsolidationDownscaleFactor    = 0.05
	ConsolidationDownscaleFloor     = 0.05
	ConsolidationDownscaleWeakBias  = 2
	ConsolidationReplayNeighborHops = 1
)

// forgetting
const (
	ForgettingBrightnessDecayPerDay     = 0.02
	ForgettingBrightnessFloor           = 0.15
	ForgettingStageIntervalDays         = 30
	ForgettingArousalSlowCoefficient    = 1
	ForgettingConnectionSlowCoefficient = 1
	ForgettingCostWeightFloor           = 1
	ForgettingCostWeightCap             = 4
	ForgettingCostWeightCurve           = 2
)

var (
	ForgettingStageWordRemovalRatios = []float64{0.2, 0.4, 0.6, 0.85}
)

// twinkle
const (
	TwinkleSmallDailyAmount          = 100
	TwinkleRecallBaseCost            = 5
	TwinkleRecallDepthCoefficient    = 10
	TwinkleRecallMaxCost             = 40
	TwinkleGistBaseCost              = 10
	TwinkleGistStageDiscount         = 3
	TwinkleGistMinCost               = 3
	TwinkleEarnWrite                 = 100
	TwinkleEarnInviteInviter         = 500
	TwinkleEarnInviteInvitee         = 500
	TwinkleEarnSignupBonus           = 500
	TwinkleInviteRewardMaxPerInviter = 10
	TwinkleLedgerPageSize            = 50
	TwinkleAdminGrantMax             = 100000
)

// store
const (
	StoreBackgroundPrice = 300
	StoreStarShaderPrice = 600
	StoreGistShaderPrice = 500
	StoreMotePrice       = 200
	StoreMoteFieldPrice  = 300
)

// achievement
const (
	AchievementRewardTier1           = 50
	AchievementRewardTier2           = 150
	AchievementRewardTier3           = 400
	AchievementRecoveryDecayStageMin = 2
	AchievementClaimToastMs          = 4000
	AchievementUnlockNoticeMax       = 2
)

// admin
const (
	AdminUserListPageSize      = 50
	AdminSearchDebounceMs      = 300
	AdminSearchScanMaxAccounts = 5000
)

// force_sim
const (
	ForceSimCharge          = 0.035
	ForceSimLinkDistance    = 22
	ForceSimCenterStrength  = 0.005
	ForceSimRepulsion       = 10
	ForceSimTickAlphaDecay  = 0.022
	ForceSimVelocityDamping = 0.62
	ForceSimMinAlpha        = 0.02
	ForceSimSettleEpsilon   = 0.0001
	ForceSimSettleTicks     = 30
	ForceSimHippocampusZMin = -16
	ForceSimHippocampusZMax = 16
	ForceSimZCenterGain     = 1.5
	ForceSimGistZOffsetMin  = 36
	ForceSimGistZOffsetMax  = 54
	ForceSimSeed            = 190019
)

// diary_reader
const (
	DiaryReaderExportPageSize             = 128
	DiaryReaderPageSize                   = 20
	DiaryReaderSearchMinQueryLength       = 2
	DiaryReaderCalendarMonthPageSize      = 31
	DiaryReaderCalendarStaleMs            = 10000
	DiaryReaderCalendarPrefetchMonths     = 1
	DiaryReaderCalendarWeekStartDay       = 0
	DiaryReaderBodyPreviewLength          = 100
	DiaryReaderRowMoodDotMax              = 4
	DiaryReaderInfiniteScrollRootMarginPx = 400
	DiaryReaderRowEstimateHeightPx        = 92
	DiaryReaderRowOverscan                = 4
	DiaryReaderRowGapPx                   = 8
	DiaryReaderRowMinWidthPx              = 288
	DiaryReaderInfiniteScrollEndThreshold = 0.5
	DiaryReaderSearchDebounceMs           = 300
)

// deletion
const (
	DeletionContributionWeakenAmount = 0.15
)

// release
const (
	ReleaseSoftDeleteRetentionDays = 30
)

// sequence
const (
	SequenceCaptionDwellMs   = 4500
	SequenceHighlightPulseMs = 1800
)

// demo
const (
	DemoDecorationSkyPreviewMs = 1000
	DemoCaptionDwellMs         = 2800
	DemoTimeTravelMonthDays    = 30
	DemoRevealHoldMs           = 2400
	DemoSweepSettleMs          = 200
)

// landing
const (
	LandingWalkthroughFadeSpanDays  = 150
	LandingWalkthroughMirrorRecalls = 5
)

// persistence
const (
	PersistenceGraphWriteBatchSize = 256
)
