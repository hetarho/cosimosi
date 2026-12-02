package ai

import (
	"errors"
	"fmt"
	"net/http"
	"os"
	"strings"

	"github.com/cosimosi/api/internal/memory"
)

// Per-capability runtime selection env. Provider identity is an ops choice,
// not a tuning value — it never enters spec/values.yaml. The two capabilities are
// selected independently (e.g. Anthropic for LLM, Voyage for embeddings).
const (
	EnvLLMProvider = "COSIMOSI_LLM_PROVIDER"
	EnvLLMAPIKey   = "COSIMOSI_LLM_API_KEY"
	EnvLLMModel    = "COSIMOSI_LLM_MODEL"

	EnvEmbeddingProvider = "COSIMOSI_EMBEDDING_PROVIDER"
	EnvEmbeddingAPIKey   = "COSIMOSI_EMBEDDING_API_KEY"
	EnvEmbeddingModel    = "COSIMOSI_EMBEDDING_MODEL"
)

var (
	// ErrUnknownProvider is returned at startup wiring for a provider name outside the
	// contract slots — never a silent default.
	ErrUnknownProvider = errors.New("ai: unknown provider name")
	// ErrProviderNotImplemented is returned at startup for a recognized contract slot
	// that has no adapter yet — also fails fast, never a silent default.
	ErrProviderNotImplemented = errors.New("ai: provider recognized but not implemented")
)

// CapabilityConfig is one capability's runtime selection: which provider, its key,
// and an optional model override. The provider's endpoint is NOT here — each adapter
// owns its own endpoint.
type CapabilityConfig struct {
	Provider string
	APIKey   string
	Model    string
}

type Adapters struct {
	Extractor       memory.Extractor
	Embedder        memory.Embedder
	Semanticizer    memory.Semanticizer
	PredictionError memory.PredictionError
	SealSuggester   memory.SealSuggester
	Mode            string
}

type FactoryOptions struct {
	LLM         CapabilityConfig
	Embedding   CapabilityConfig
	Meter       *Meter
	HTTPClients HTTPClients

	// Pre-built clients bypass registry selection — used by tests and by callers that
	// inject a client directly. When set, the matching CapabilityConfig key is ignored.
	LLMClient       LLMClient
	EmbeddingClient EmbeddingClient
}

// HTTPClients are deployment-owned vendor transports. Provider adapters own request
// shape and endpoints; composition roots own network timeout policy.
type HTTPClients struct {
	LLMByProvider       map[string]*http.Client
	EmbeddingByProvider map[string]*http.Client
}

func (c HTTPClients) ForLLM(provider string) *http.Client {
	return c.LLMByProvider[strings.ToLower(strings.TrimSpace(provider))]
}

func (c HTTPClients) ForEmbedding(provider string) *http.Client {
	return c.EmbeddingByProvider[strings.ToLower(strings.TrimSpace(provider))]
}

func NewAdaptersFromEnv(opts FactoryOptions) (Adapters, error) {
	if opts.LLM == (CapabilityConfig{}) {
		opts.LLM = CapabilityConfig{
			Provider: strings.TrimSpace(os.Getenv(EnvLLMProvider)),
			APIKey:   strings.TrimSpace(os.Getenv(EnvLLMAPIKey)),
			Model:    strings.TrimSpace(os.Getenv(EnvLLMModel)),
		}
	}
	if opts.Embedding == (CapabilityConfig{}) {
		opts.Embedding = CapabilityConfig{
			Provider: strings.TrimSpace(os.Getenv(EnvEmbeddingProvider)),
			APIKey:   strings.TrimSpace(os.Getenv(EnvEmbeddingAPIKey)),
			Model:    strings.TrimSpace(os.Getenv(EnvEmbeddingModel)),
		}
	}
	return NewAdapters(opts)
}

func NewAdapters(opts FactoryOptions) (Adapters, error) {
	meter := opts.Meter
	if meter == nil {
		meter = NewMeter()
	}

	// LLM capability drives both the Extractor and the Semanticizer; one metered
	// client is shared so the daily cap counts all LLM calls per user together.
	// An injected client is labeled "real" (its provider is not env-selected); a
	// registry-selected client is labeled by its provider name.
	llmClient := opts.LLMClient
	llmMode := "real"
	if llmClient == nil {
		if opts.LLM.APIKey != "" {
			client, err := newLLMClient(opts.LLM, opts.HTTPClients.ForLLM(opts.LLM.Provider))
			if err != nil {
				return Adapters{}, err
			}
			llmClient = client
			llmMode = providerLabel(opts.LLM.Provider)
		} else if opts.LLM.Provider != "" {
			// A named provider with no key is a misconfiguration, not a request for the mock:
			// fail fast so a deploy can't silently serve mock extractions under a real provider.
			return Adapters{}, fmt.Errorf("ai: LLM provider %q configured without an API key (%s)", opts.LLM.Provider, EnvLLMAPIKey)
		}
	}

	embeddingClient := opts.EmbeddingClient
	embeddingMode := "real"
	if embeddingClient == nil {
		if opts.Embedding.APIKey != "" {
			client, err := newEmbeddingClient(
				opts.Embedding,
				opts.HTTPClients.ForEmbedding(opts.Embedding.Provider),
			)
			if err != nil {
				return Adapters{}, err
			}
			embeddingClient = client
			embeddingMode = providerLabel(opts.Embedding.Provider)
		} else if opts.Embedding.Provider != "" {
			return Adapters{}, fmt.Errorf("ai: embedding provider %q configured without an API key (%s)", opts.Embedding.Provider, EnvEmbeddingAPIKey)
		}
	}

	var (
		extractor       memory.Extractor
		semanticizer    memory.Semanticizer
		predictionError memory.PredictionError
		sealSuggester   memory.SealSuggester
		embedder        memory.Embedder
	)

	if llmClient != nil {
		metered := newMeteredLLMClient(llmClient, meter)
		realExtractor, err := NewRealExtractor(metered)
		if err != nil {
			return Adapters{}, err
		}
		realSemanticizer, err := NewRealSemanticizer(metered)
		if err != nil {
			return Adapters{}, err
		}
		realPredictionError, err := NewRealPredictionError(metered)
		if err != nil {
			return Adapters{}, err
		}
		realSealSuggester, err := NewRealSealSuggester(metered)
		if err != nil {
			return Adapters{}, err
		}
		extractor = realExtractor
		semanticizer = realSemanticizer
		predictionError = realPredictionError
		sealSuggester = realSealSuggester
	} else {
		extractor = NewMockExtractor()
		semanticizer = NewMockSemanticizer()
		predictionError = NewMockPredictionError()
		sealSuggester = NewMockSealSuggester()
		llmMode = "mock"
	}

	if embeddingClient != nil {
		metered := newMeteredEmbeddingClient(embeddingClient, meter)
		realEmbedder, err := NewRealEmbedder(metered)
		if err != nil {
			return Adapters{}, err
		}
		embedder = realEmbedder
	} else {
		embedder = NewMockEmbedder()
		embeddingMode = "mock"
	}

	return Adapters{
		Extractor:       extractor,
		Embedder:        embedder,
		Semanticizer:    semanticizer,
		PredictionError: predictionError,
		SealSuggester:   sealSuggester,
		Mode:            fmt.Sprintf("llm=%s embedding=%s", llmMode, embeddingMode),
	}, nil
}

func newLLMClient(cfg CapabilityConfig, httpClient *http.Client) (LLMClient, error) {
	entry, err := providers.llm.lookup(cfg.Provider)
	if err != nil {
		return nil, err
	}
	return entry.client(providerConfig(cfg, httpClient))
}

func newEmbeddingClient(cfg CapabilityConfig, httpClient *http.Client) (EmbeddingClient, error) {
	entry, err := providers.embedding.lookup(cfg.Provider)
	if err != nil {
		return nil, err
	}
	return entry.client(providerConfig(cfg, httpClient))
}

func providerConfig(cfg CapabilityConfig, httpClient *http.Client) ProviderConfig {
	return ProviderConfig{APIKey: cfg.APIKey, Model: cfg.Model, HTTPClient: httpClient}
}

// ValidateLLMProvider / ValidateEmbeddingProvider report whether a provider slot is known and
// implemented — the same registry semantics NewAdapters uses — WITHOUT building a client. The
// admin console (the admin console) calls them before persisting a SetAIConfig, so an unknown or
// recognized-but-unimplemented provider is refused at write time, never silently stored to fail at
// the next AI call. The embedding dimension itself is still enforced when the client is built /
// first used (the AI-provider abstraction); model is accepted here for that future static check.
func ValidateLLMProvider(provider string, _ string) error {
	_, err := providers.llm.lookup(provider)
	return err
}

func ValidateEmbeddingProvider(provider string, _ string) error {
	_, err := providers.embedding.lookup(provider)
	return err
}

// ProviderValidator adapts the package validators to the admin console's consumer-owned
// AIProviderValidator port (satisfied structurally at the composition root).
type ProviderValidator struct{}

func (ProviderValidator) ValidateLLM(provider string, model string) error {
	return ValidateLLMProvider(provider, model)
}

func (ProviderValidator) ValidateEmbedding(provider string, model string) error {
	return ValidateEmbeddingProvider(provider, model)
}

func providerLabel(provider string) string {
	if p := strings.ToLower(strings.TrimSpace(provider)); p != "" {
		return p
	}
	return "real"
}
