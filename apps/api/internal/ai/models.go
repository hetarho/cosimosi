package ai

import (
	"context"
	"net/http"
)

// The model-listing seam reports which model ids a provider currently serves per capability,
// in vendor-neutral shape. A provider registers its lister with its client (registry.go); whether a
// listing is the selectable set or input help is the capability's declared ModelPolicy (AI-40).
// Nothing here validates or persists a selection.

// ModelInfo is one model id a provider currently serves. DisplayName is optional vendor sugar;
// ID is what a capability selection's model field takes.
type ModelInfo struct {
	ID          string
	DisplayName string
}

// ModelLister fetches the models a provider currently serves for one capability. Live vendors
// query their listing endpoint with cfg.APIKey; a vendor with no listing endpoint answers from
// its adapter-owned curated set.
type ModelLister func(ctx context.Context, cfg ProviderConfig) ([]ModelInfo, error)

// ListLLMModels / ListEmbeddingModels resolve a provider's lister with the same
// unknown / recognized-but-unimplemented semantics as the client factories.
func ListLLMModels(ctx context.Context, cfg CapabilityConfig, clients ...*http.Client) ([]ModelInfo, error) {
	entry, err := providers.llm.lookup(cfg.Provider)
	if err != nil {
		return nil, err
	}
	return entry.lister(ctx, providerConfig(cfg, firstHTTPClient(clients)))
}

func ListEmbeddingModels(ctx context.Context, cfg CapabilityConfig, clients ...*http.Client) ([]ModelInfo, error) {
	entry, err := providers.embedding.lookup(cfg.Provider)
	if err != nil {
		return nil, err
	}
	return entry.lister(ctx, providerConfig(cfg, firstHTTPClient(clients)))
}

func firstHTTPClient(clients []*http.Client) *http.Client {
	if len(clients) == 0 {
		return nil
	}
	return clients[0]
}
