package ai

import (
	"fmt"
	"maps"
	"slices"
	"strings"
)

// The provider registry is the driver seam (AI-6, AI-40): a provider subpackage registers each
// capability it serves from init(), so this package never imports a vendor subpackage (that would be
// an import cycle) and cmd/* blank-imports the providers it wants. One table per capability holds
// that capability's providers, their clients and listers, and the one model policy they all declare,
// so every consumer — the factory, the listing RPC, the admin console, the legacy-selection
// preflight — reads the same answer from one place and none of them names a vendor.

// ModelPolicy is how a capability's model listing binds a selection (AI-40). The provider declares
// it; admin enforces it on save and the console renders it.
type ModelPolicy string

const (
	// ModelPolicyCurated: the listing is the selectable set — a save needs a non-empty model inside
	// the current listing, with no default, unlisted or custom id, and a listing failure blocks it.
	ModelPolicyCurated ModelPolicy = "curated"
	// ModelPolicyAdvisory: the listing is input help — any model id may be saved and the client
	// build enforces it.
	ModelPolicyAdvisory ModelPolicy = "advisory"
)

func (p ModelPolicy) known() bool {
	return p == ModelPolicyCurated || p == ModelPolicyAdvisory
}

// LLMRegistration is one provider's LLM capability: its client constructor, its model lister and
// the capability's model policy.
type LLMRegistration struct {
	Name   string
	Client func(ProviderConfig) (LLMClient, error)
	Lister ModelLister
	Policy ModelPolicy
}

// EmbeddingRegistration is one provider's embedding capability.
type EmbeddingRegistration struct {
	Name   string
	Client func(ProviderConfig) (EmbeddingClient, error)
	Lister ModelLister
	Policy ModelPolicy
}

// RegisterLLM / RegisterEmbedding add one provider to a capability. A registration with no name, no
// client, no lister, an unknown policy, a duplicate name, or a policy other than the one earlier
// registrations of the capability declared is a programming error and panics at init.
func RegisterLLM(r LLMRegistration) {
	providers.llm.register(r.Name, r.Client, r.Lister, r.Policy)
}

func RegisterEmbedding(r EmbeddingRegistration) {
	providers.embedding.register(r.Name, r.Client, r.Lister, r.Policy)
}

// embeddingSlots are the embedding providers the seam names even without an adapter, so the console
// can keep a key for them (AI-11). LLM keeps no dormant slot: its slots are its registrations.
var embeddingSlots = []string{"voyage", "openai", "gemini"}

// providers is the process registry, filled by provider init()s before main runs.
var providers = newRegistry()

type registry struct {
	llm       capabilityRegistry[LLMClient]
	embedding capabilityRegistry[EmbeddingClient]
}

func newRegistry() *registry {
	return &registry{
		llm: capabilityRegistry[LLMClient]{
			capability: "llm",
			entries:    map[string]registration[LLMClient]{},
		},
		embedding: capabilityRegistry[EmbeddingClient]{
			capability: "embedding",
			slots:      embeddingSlots,
			entries:    map[string]registration[EmbeddingClient]{},
		},
	}
}

type registration[C any] struct {
	client func(ProviderConfig) (C, error)
	lister ModelLister
}

// capabilityRegistry is one capability's providers and their shared model policy.
type capabilityRegistry[C any] struct {
	capability string   // "llm" | "embedding": error wording only
	slots      []string // providers named without an adapter; registrations add to them
	policy     ModelPolicy
	entries    map[string]registration[C]
}

func (c *capabilityRegistry[C]) register(
	name string,
	client func(ProviderConfig) (C, error),
	lister ModelLister,
	policy ModelPolicy,
) {
	key := normalizeProvider(name)
	switch {
	case key == "":
		panic(fmt.Sprintf("ai: %s registration without a provider name", c.capability))
	case client == nil:
		panic(fmt.Sprintf("ai: %s provider %q registered without a client", c.capability, key))
	case lister == nil:
		panic(fmt.Sprintf("ai: %s provider %q registered without a model lister", c.capability, key))
	case !policy.known():
		panic(fmt.Sprintf("ai: %s provider %q declares unknown model policy %q", c.capability, key, policy))
	case c.policy != "" && c.policy != policy:
		panic(fmt.Sprintf(
			"ai: %s provider %q declares model policy %q, but the capability's providers declare %q",
			c.capability, key, policy, c.policy,
		))
	}
	if _, dup := c.entries[key]; dup {
		panic(fmt.Sprintf("ai: %s provider %q registered twice", c.capability, key))
	}
	c.policy = policy
	c.entries[key] = registration[C]{client: client, lister: lister}
}

// lookup resolves a provider with the factory's error semantics: a named slot without an adapter is
// ErrProviderNotImplemented, anything else unregistered is ErrUnknownProvider.
func (c *capabilityRegistry[C]) lookup(provider string) (registration[C], error) {
	key := normalizeProvider(provider)
	if entry, ok := c.entries[key]; ok {
		return entry, nil
	}
	if slices.Contains(c.slots, key) {
		return registration[C]{}, fmt.Errorf("%w: %s provider %q", ErrProviderNotImplemented, c.capability, provider)
	}
	return registration[C]{}, fmt.Errorf("%w: %s provider %q", ErrUnknownProvider, c.capability, provider)
}

func (c *capabilityRegistry[C]) implemented(provider string) bool {
	_, ok := c.entries[normalizeProvider(provider)]
	return ok
}

func (c *capabilityRegistry[C]) supports(provider string) bool {
	key := normalizeProvider(provider)
	return c.implemented(key) || slices.Contains(c.slots, key)
}

// names is the sorted set of registered providers.
func (c *capabilityRegistry[C]) names() []string {
	return slices.Sorted(maps.Keys(c.entries))
}

// slotNames is the sorted union of the named slots and the registrations.
func (c *capabilityRegistry[C]) slotNames() []string {
	out := append(c.names(), c.slots...)
	slices.Sort(out)
	return slices.Compact(out)
}

func (c *capabilityRegistry[C]) modelPolicy() (ModelPolicy, bool) {
	return c.policy, c.policy != ""
}

func normalizeProvider(provider string) string {
	return strings.ToLower(strings.TrimSpace(provider))
}

// ProviderSlots is the union of every provider the seam supports across capabilities — the set the
// admin console offers per-provider API-key management for. Sorted, deduplicated.
func ProviderSlots() []string {
	out := append(providers.llm.slotNames(), providers.embedding.slotNames()...)
	slices.Sort(out)
	return slices.Compact(out)
}

// LLMProviders is the sorted set of registered LLM providers: the LLM slot set (AI-40). One entry
// means the LLM provider identity is implied (AI-14).
func LLMProviders() []string {
	return providers.llm.names()
}

// SupportsLLM / SupportsEmbedding report whether a provider slot offers that capability — the admin
// console filters each capability's selectable providers by this. An LLM slot exists only as a
// registration, so SupportsLLM equals ImplementedLLM.
func SupportsLLM(provider string) bool {
	return providers.llm.supports(provider)
}

func SupportsEmbedding(provider string) bool {
	return providers.embedding.supports(provider)
}

// ImplementedLLM / ImplementedEmbedding report whether a concrete adapter is registered for the
// provider (vs a named-but-unbuilt slot).
func ImplementedLLM(provider string) bool {
	return providers.llm.implemented(provider)
}

func ImplementedEmbedding(provider string) bool {
	return providers.embedding.implemented(provider)
}

// LLMModelPolicy / EmbeddingModelPolicy report the policy the capability's providers declared;
// ok is false while nothing is registered for the capability.
func LLMModelPolicy() (ModelPolicy, bool) {
	return providers.llm.modelPolicy()
}

func EmbeddingModelPolicy() (ModelPolicy, bool) {
	return providers.embedding.modelPolicy()
}
