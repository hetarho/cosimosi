// Package openrouter is the OpenRouter adapter for the internal/ai LLMClient capability (AI-11).
// It owns vendor knowledge only — HTTP transport, auth, the explicit model id, native structured
// output, privacy routing, model listing and error normalization — and holds no task prompt or
// domain DTO.
//
// One file per reason to change: transport.go (the shared HTTP path and failure mapping), chat.go
// (the LLMClient), models.go (the catalog lister), allowlist.go (the curated models) and this file,
// the package's registration point.
package openrouter

import "github.com/cosimosi/api/internal/ai"

const providerName = "openrouter"

func init() {
	ai.RegisterLLM(ai.LLMRegistration{
		Name:   providerName,
		Client: New,
		Lister: ListModels,
		Policy: ai.ModelPolicyCurated,
	})
}
