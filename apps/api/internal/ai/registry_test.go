package ai

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"
)

// useTestRegistry swaps the process registry for an empty one for the duration of a test, so a
// test's fake providers never leak into another test and re-running a test never re-registers.
func useTestRegistry(t *testing.T) {
	t.Helper()
	previous := providers
	providers = newRegistry()
	t.Cleanup(func() { providers = previous })
}

func stubLLM(ProviderConfig) (LLMClient, error) { return stubLLMClient{}, nil }

func stubEmbedding(ProviderConfig) (EmbeddingClient, error) { return &fakeEmbeddingClient{}, nil }

func stubLister(context.Context, ProviderConfig) ([]ModelInfo, error) { return nil, nil }

func registerTestLLM(t *testing.T, name string, client func(ProviderConfig) (LLMClient, error)) {
	t.Helper()
	RegisterLLM(LLMRegistration{Name: name, Client: client, Lister: stubLister, Policy: ModelPolicyCurated})
}

func mustPanic(t *testing.T, want string, register func()) {
	t.Helper()
	defer func() {
		got := recover()
		if got == nil {
			t.Fatalf("registration did not panic, want %q", want)
		}
		if message, _ := got.(string); !strings.Contains(message, want) {
			t.Fatalf("panic = %v, want it to mention %q", got, want)
		}
	}()
	register()
}

// A capability always has one well-formed policy and one entry per provider: anything else is a
// programming error caught at init.
func TestRegistrationRefusesIncompleteDuplicateOrMixedPolicyEntries(t *testing.T) {
	r := newRegistry()
	r.llm.register("openrouter", stubLLM, stubLister, ModelPolicyCurated)

	mustPanic(t, "without a provider name", func() { r.llm.register("  ", stubLLM, stubLister, ModelPolicyCurated) })
	mustPanic(t, "without a client", func() { r.llm.register("x", nil, stubLister, ModelPolicyCurated) })
	mustPanic(t, "without a model lister", func() { r.llm.register("x", stubLLM, nil, ModelPolicyCurated) })
	mustPanic(t, "unknown model policy", func() { r.llm.register("x", stubLLM, stubLister, "free") })
	mustPanic(t, "registered twice", func() { r.llm.register(" OpenRouter ", stubLLM, stubLister, ModelPolicyCurated) })
	mustPanic(t, "capability's providers declare", func() {
		r.llm.register("deepseek", stubLLM, stubLister, ModelPolicyAdvisory)
	})

	r.embedding.register("voyage", stubEmbedding, stubLister, ModelPolicyAdvisory)
	mustPanic(t, "capability's providers declare", func() {
		r.embedding.register("openai", stubEmbedding, stubLister, ModelPolicyCurated)
	})
	if got := r.llm.names(); !slices.Equal(got, []string{"openrouter"}) {
		t.Fatalf("refused registrations leaked into the table: %v", got)
	}
}

func TestModelPolicyIsReportedPerCapability(t *testing.T) {
	useTestRegistry(t)
	if _, ok := LLMModelPolicy(); ok {
		t.Fatal("an empty LLM capability reported a policy")
	}
	if _, ok := EmbeddingModelPolicy(); ok {
		t.Fatal("an empty embedding capability reported a policy")
	}

	registerTestLLM(t, "openrouter", stubLLM)
	RegisterEmbedding(EmbeddingRegistration{Name: "voyage", Client: stubEmbedding, Lister: stubLister, Policy: ModelPolicyAdvisory})
	if policy, ok := LLMModelPolicy(); !ok || policy != ModelPolicyCurated {
		t.Fatalf("LLMModelPolicy = %q, %v; want curated", policy, ok)
	}
	if policy, ok := EmbeddingModelPolicy(); !ok || policy != ModelPolicyAdvisory {
		t.Fatalf("EmbeddingModelPolicy = %q, %v; want advisory", policy, ok)
	}
}

// The LLM slot set is exactly the registered LLM providers (AI-40): no dormant LLM-only slot
// survives, while embedding keeps its named slots and ProviderSlots is the union.
func TestLLMSlotsAreTheRegistrationsAndEmbeddingKeepsItsSlots(t *testing.T) {
	useTestRegistry(t)
	registerTestLLM(t, "openrouter", stubLLM)
	registerTestLLM(t, "Deepseek", stubLLM)
	registerTestLLM(t, "anthropic", stubLLM)
	RegisterEmbedding(EmbeddingRegistration{Name: "voyage", Client: stubEmbedding, Lister: stubLister, Policy: ModelPolicyAdvisory})

	if got := LLMProviders(); !slices.Equal(got, []string{"anthropic", "deepseek", "openrouter"}) {
		t.Fatalf("LLMProviders = %v", got)
	}
	for _, provider := range []string{"openrouter", " DeepSeek ", "anthropic", "openai", "glm", "gemini", "kimi", "voyage"} {
		if SupportsLLM(provider) != ImplementedLLM(provider) {
			t.Fatalf("SupportsLLM(%q) = %v but ImplementedLLM = %v", provider, SupportsLLM(provider), ImplementedLLM(provider))
		}
	}
	for _, dormant := range []string{"openai", "glm", "gemini", "kimi"} {
		if SupportsLLM(dormant) {
			t.Fatalf("dormant LLM slot %q is still offered", dormant)
		}
	}
	for _, slot := range embeddingSlots {
		if !SupportsEmbedding(slot) {
			t.Fatalf("embedding slot %q lost", slot)
		}
	}
	if !ImplementedEmbedding("voyage") || ImplementedEmbedding("openai") {
		t.Fatal("embedding implementation flags do not follow the registrations")
	}
	want := []string{"anthropic", "deepseek", "gemini", "openai", "openrouter", "voyage"}
	if got := ProviderSlots(); !slices.Equal(got, want) {
		t.Fatalf("ProviderSlots = %v, want %v", got, want)
	}

	if err := ValidateLLMProvider("openai", ""); !errors.Is(err, ErrUnknownProvider) {
		t.Fatalf("a former dormant LLM slot = %v, want ErrUnknownProvider", err)
	}
	if err := ValidateEmbeddingProvider("gemini", ""); !errors.Is(err, ErrProviderNotImplemented) {
		t.Fatalf("a dormant embedding slot = %v, want ErrProviderNotImplemented", err)
	}
}
