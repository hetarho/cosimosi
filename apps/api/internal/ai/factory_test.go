package ai

import (
	"context"
	"errors"
	"net/http"
	"testing"
	"time"

	"github.com/cosimosi/api/internal/platform"
)

func TestRateLimitedErrorHonorsRetryAfterHint(t *testing.T) {
	withHint := &RateLimitedError{Provider: "voyage", RetryAfter: time.Hour}
	before := time.Now().UTC()
	at := withHint.RetryAt()
	if at.Before(before.Add(time.Hour - time.Minute)) {
		t.Fatalf("RetryAt = %s, want at least ~1h out (honoring Retry-After)", at)
	}

	noHint := &RateLimitedError{Provider: "voyage"}
	if !noHint.RetryAt().IsZero() {
		t.Fatalf("RetryAt with no hint = %s, want zero (fall back to backoff)", noHint.RetryAt())
	}
}

func TestHTTPClientsAreProviderSpecific(t *testing.T) {
	deepSeek := &http.Client{}
	voyage := &http.Client{}
	clients := HTTPClients{
		LLMByProvider:       map[string]*http.Client{"deepseek": deepSeek},
		EmbeddingByProvider: map[string]*http.Client{"voyage": voyage},
	}
	if clients.ForLLM(" DeepSeek ") != deepSeek || clients.ForEmbedding("VOYAGE") != voyage {
		t.Fatal("provider-specific HTTP clients did not normalize provider identifiers")
	}
	if clients.ForLLM("anthropic") != nil {
		t.Fatal("DeepSeek timeout policy leaked into Anthropic's SDK-owned transport")
	}
}

func TestFactorySelectsProvidersIndependentlyPerCapability(t *testing.T) {
	llmStub := &fakeLLMClient{response: []byte(`{"memories":[{"name":"Market","mood":"CALM","source_text":"market","neurons":[{"name":"market","type":"semantic"}]}]}`)}
	embStub := &fakeEmbeddingClient{}
	var gotLLMConfig, gotEmbeddingConfig ProviderConfig
	useTestRegistry(t)
	registerTestLLM(t, "teststub", func(cfg ProviderConfig) (LLMClient, error) {
		gotLLMConfig = cfg
		return llmStub, nil
	})
	RegisterEmbedding(EmbeddingRegistration{
		Name: "teststub",
		Client: func(cfg ProviderConfig) (EmbeddingClient, error) {
			gotEmbeddingConfig = cfg
			return embStub, nil
		},
		Lister: stubLister,
		Policy: ModelPolicyAdvisory,
	})

	t.Run("both keys absent select the mock per capability", func(t *testing.T) {
		adapters, err := NewAdapters(FactoryOptions{})
		if err != nil {
			t.Fatalf("NewAdapters failed: %v", err)
		}
		if adapters.Mode != "llm=mock embedding=mock" {
			t.Fatalf("mode = %q, want llm=mock embedding=mock", adapters.Mode)
		}
	})

	t.Run("one capability real, the other mock", func(t *testing.T) {
		adapters, err := NewAdapters(FactoryOptions{
			LLM:   CapabilityConfig{Provider: "teststub", APIKey: "key"},
			Meter: newMeter(10, fixedNow),
		})
		if err != nil {
			t.Fatalf("NewAdapters failed: %v", err)
		}
		if adapters.Mode != "llm=teststub embedding=mock" {
			t.Fatalf("mode = %q, want llm=teststub embedding=mock", adapters.Mode)
		}
		// The selected provider is reached through the metering seam.
		ctx := platform.ContextWithUserID(context.Background(), "user-1")
		before := llmStub.calls
		if _, err := adapters.Extractor.Split(ctx, "market", fixedNow(), nil); err != nil {
			t.Fatalf("Split failed: %v", err)
		}
		if llmStub.calls != before+1 || llmStub.lastRequest.MaxOutputTokens == 0 {
			t.Fatalf("provider not metered: calls delta wrong or token cap unset (cap=%d)", llmStub.lastRequest.MaxOutputTokens)
		}
	})

	t.Run("both capabilities real and independent", func(t *testing.T) {
		llmHTTPClient := &http.Client{}
		embeddingHTTPClient := &http.Client{}
		adapters, err := NewAdapters(FactoryOptions{
			LLM:       CapabilityConfig{Provider: "teststub", APIKey: "key"},
			Embedding: CapabilityConfig{Provider: "teststub", APIKey: "key"},
			Meter:     newMeter(10, fixedNow),
			HTTPClients: HTTPClients{
				LLMByProvider:       map[string]*http.Client{"teststub": llmHTTPClient},
				EmbeddingByProvider: map[string]*http.Client{"teststub": embeddingHTTPClient},
			},
		})
		if err != nil {
			t.Fatalf("NewAdapters failed: %v", err)
		}
		if adapters.Mode != "llm=teststub embedding=teststub" {
			t.Fatalf("mode = %q, want llm=teststub embedding=teststub", adapters.Mode)
		}
		if gotLLMConfig.HTTPClient != llmHTTPClient || gotEmbeddingConfig.HTTPClient != embeddingHTTPClient {
			t.Fatal("factory did not pass the composition-root HTTP clients to provider constructors")
		}
	})

	t.Run("recognized but unimplemented slot is a startup error", func(t *testing.T) {
		// LLM keeps no dormant slot (AI-40): a former one is simply unknown.
		_, err := NewAdapters(FactoryOptions{LLM: CapabilityConfig{Provider: "openai", APIKey: "key"}})
		if !errors.Is(err, ErrUnknownProvider) {
			t.Fatalf("error = %v, want ErrUnknownProvider", err)
		}
		_, err = NewAdapters(FactoryOptions{Embedding: CapabilityConfig{Provider: "gemini", APIKey: "key"}})
		if !errors.Is(err, ErrProviderNotImplemented) {
			t.Fatalf("embedding error = %v, want ErrProviderNotImplemented", err)
		}
	})

	t.Run("unknown provider name is a startup error, never a silent default", func(t *testing.T) {
		_, err := NewAdapters(FactoryOptions{LLM: CapabilityConfig{Provider: "acme", APIKey: "key"}})
		if !errors.Is(err, ErrUnknownProvider) {
			t.Fatalf("error = %v, want ErrUnknownProvider", err)
		}
		// A key present with no provider name is also unknown, not a silent default.
		_, err = NewAdapters(FactoryOptions{Embedding: CapabilityConfig{APIKey: "key"}})
		if !errors.Is(err, ErrUnknownProvider) {
			t.Fatalf("empty-provider error = %v, want ErrUnknownProvider", err)
		}
	})

	t.Run("named provider without an API key is a startup error, not a silent mock", func(t *testing.T) {
		_, err := NewAdapters(FactoryOptions{LLM: CapabilityConfig{Provider: "teststub"}})
		if err == nil {
			t.Fatal("named LLM provider with no key did not error; it must not silently fall back to the mock")
		}
		_, err = NewAdapters(FactoryOptions{Embedding: CapabilityConfig{Provider: "teststub"}})
		if err == nil {
			t.Fatal("named embedding provider with no key did not error; it must not silently fall back to the mock")
		}
	})

	t.Run("injected client bypasses registry selection", func(t *testing.T) {
		adapters, err := NewAdapters(FactoryOptions{
			LLMClient:       llmStub,
			EmbeddingClient: embStub,
			Meter:           newMeter(10, fixedNow),
		})
		if err != nil {
			t.Fatalf("NewAdapters failed: %v", err)
		}
		if adapters.Mode != "llm=real embedding=real" {
			t.Fatalf("mode = %q, want llm=real embedding=real", adapters.Mode)
		}
	})
}
