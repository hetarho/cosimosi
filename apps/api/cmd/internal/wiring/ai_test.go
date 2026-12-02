package wiring

import (
	"context"
	"errors"
	"testing"

	"github.com/cosimosi/api/internal/ai"
)

func TestAIHTTPClientsBudgetEveryRegisteredNetworkProvider(t *testing.T) {
	clients := AIHTTPClients()
	if got := clients.ForLLM("openrouter"); got == nil || got.Timeout != openRouterHTTPTimeout {
		t.Fatalf("openrouter client = %+v, want the %v gateway budget", got, openRouterHTTPTimeout)
	}
	if got := clients.ForLLM("deepseek"); got == nil || got.Timeout != deepSeekHTTPTimeout {
		t.Fatalf("deepseek client = %+v, want %v", got, deepSeekHTTPTimeout)
	}
	if got := clients.ForEmbedding("voyage"); got == nil || got.Timeout != voyageHTTPTimeout {
		t.Fatalf("voyage client = %+v, want %v", got, voyageHTTPTimeout)
	}
}

type storedLLM struct{ provider string }

func (s storedLLM) ReadCapabilityConfig(_ context.Context, capability string) (string, string, bool, error) {
	if capability != "llm" || s.provider == "" {
		return "", "", false, nil
	}
	return s.provider, "some-model", true, nil
}

func (storedLLM) ReadProviderKey(context.Context, string) ([]byte, bool, error) {
	return nil, false, errors.New("the preflight must never read a key row")
}

// The roots' one preflight helper serves the transition set: a direct or gateway selection passes,
// a dropped slot or an unregistered env provider stops the process (AI-23, AI-41).
func TestPreflightAIRefusesALegacyLLMSelection(t *testing.T) {
	t.Setenv(ai.EnvLLMProvider, "")
	for _, provider := range []string{"", "anthropic", "deepseek", "openrouter"} {
		if err := PreflightAI(context.Background(), storedLLM{provider: provider}); err != nil {
			t.Fatalf("stored %q: %v", provider, err)
		}
	}
	if err := PreflightAI(context.Background(), storedLLM{provider: "kimi"}); !errors.Is(err, ai.ErrLegacyLLMSelection) {
		t.Fatalf("stored dropped slot = %v, want ErrLegacyLLMSelection", err)
	}
	t.Setenv(ai.EnvLLMProvider, "openai")
	if err := PreflightAI(context.Background(), nil); !errors.Is(err, ai.ErrLegacyLLMSelection) {
		t.Fatalf("env outside the set = %v, want ErrLegacyLLMSelection", err)
	}
}
