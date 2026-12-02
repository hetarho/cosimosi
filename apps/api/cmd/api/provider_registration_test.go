package main

import (
	"slices"
	"testing"

	"github.com/cosimosi/api/internal/ai"
)

// The API serves the LLM transition set (AI-41) under one curated policy and Voyage embeddings under
// an advisory one (AI-40). The cutover changes this expectation to {openrouter} and nothing else.
func TestProductionAPIRegistersTheTransitionSet(t *testing.T) {
	if got, want := ai.LLMProviders(), []string{"anthropic", "deepseek", "openrouter"}; !slices.Equal(got, want) {
		t.Fatalf("LLM providers = %v, want %v", got, want)
	}
	if policy, ok := ai.LLMModelPolicy(); !ok || policy != ai.ModelPolicyCurated {
		t.Fatalf("LLM model policy = %q, %v; want curated", policy, ok)
	}
	if !ai.ImplementedEmbedding("voyage") || ai.ImplementedEmbedding("openai") || ai.ImplementedEmbedding("gemini") {
		t.Fatal("embedding registrations are not exactly {voyage}")
	}
	if policy, ok := ai.EmbeddingModelPolicy(); !ok || policy != ai.ModelPolicyAdvisory {
		t.Fatalf("embedding model policy = %q, %v; want advisory", policy, ok)
	}
	for _, provider := range ai.LLMProviders() {
		if !(aiProviderCatalog{}).ImplementedLLM(provider) {
			t.Fatalf("provider catalog does not report %q as implemented", provider)
		}
	}
}
