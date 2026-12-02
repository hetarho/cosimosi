package wiring

import (
	"context"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/cosimosi/api/internal/ai"

	// Blank imports register the available provider adapters into internal/ai's registry; the set
	// imported here is the set the roots serve. Provider + key are read per capability
	// (COSIMOSI_LLM_* / COSIMOSI_EMBEDDING_*); a missing key selects the keyless mock, an unknown
	// provider name is an error. Adding a provider = a new subpackage + one blank import here, no
	// consumer change.
	//
	// LLM: the transition set (AI-41). `anthropic` and `deepseek` stay until the evidence gate admits
	// an OpenRouter model; the cutover deletes their two imports (and packages), after which the
	// registry implies `openrouter` and the preflight refuses a stored direct selection — no other
	// edit here.
	_ "github.com/cosimosi/api/internal/ai/anthropic"
	_ "github.com/cosimosi/api/internal/ai/deepseek"
	_ "github.com/cosimosi/api/internal/ai/openrouter"
	_ "github.com/cosimosi/api/internal/ai/voyage"
)

const (
	// Network budgets are deployment policy, not product tuning.
	deepSeekHTTPTimeout = 60 * time.Second
	// openRouterHTTPTimeout covers a gateway call that may fall back between endpoints of the one
	// selected model (AI-21); a deployment budget to revisit against the recorded p95 in
	// internal/ai/openrouter/EVALUATION.md.
	openRouterHTTPTimeout = 120 * time.Second
	voyageHTTPTimeout     = 30 * time.Second
)

// AIHTTPClients are the per-provider network budgets every process calls providers with.
func AIHTTPClients() ai.HTTPClients {
	return ai.HTTPClients{
		LLMByProvider: map[string]*http.Client{
			"deepseek":   {Timeout: deepSeekHTTPTimeout},
			"openrouter": {Timeout: openRouterHTTPTimeout},
		},
		EmbeddingByProvider: map[string]*http.Client{
			"voyage": {Timeout: voyageHTTPTimeout},
		},
	}
}

// AIAdapters resolve the effective provider config on each call — the admin console's stored
// selection, then env, then the keyless mock — so a SetAIConfig reaches every process without a
// redeploy. The meter counts the calling process's own provider calls.
func AIAdapters(configs ai.ConfigReader, decrypter ai.KeyDecrypter, meter *ai.Meter, logger *log.Logger) ai.Adapters {
	return ai.NewResolvingAdapters(ai.NewRuntimeConfigSource(configs, decrypter), meter, logger, AIHTTPClients())
}

// PreflightAI stops a root before it serves work when the stored or env LLM selection names a
// provider this build does not register (AI-23). It reads the stored selection only — no key row —
// and writes nothing; a nil reader (no database) checks the env alone. Both roots call it.
func PreflightAI(ctx context.Context, configs ai.ConfigReader) error {
	return ai.PreflightLLMConfig(ctx, configs, os.Getenv)
}
