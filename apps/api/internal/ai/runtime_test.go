package ai

import (
	"context"
	"errors"
	"strings"
	"testing"
)

type fakeSelection struct {
	provider string
	model    string
}

type fakeConfigReader struct {
	selections map[string]fakeSelection
	keys       map[string][]byte
}

func (f fakeConfigReader) ReadCapabilityConfig(_ context.Context, capability string) (string, string, bool, error) {
	sel, ok := f.selections[capability]
	if !ok {
		return "", "", false, nil
	}
	return sel.provider, sel.model, true, nil
}

func (f fakeConfigReader) ReadProviderKey(_ context.Context, provider string) ([]byte, bool, error) {
	key, ok := f.keys[provider]
	if !ok {
		return nil, false, nil
	}
	return key, true, nil
}

type plainDecrypter struct{}

func (plainDecrypter) Decrypt(ciphertext []byte) ([]byte, error) {
	return ciphertext, nil
}

type failingDecrypter struct{ err error }

func (d failingDecrypter) Decrypt([]byte) ([]byte, error) {
	return nil, d.err
}

// A capability that selects a provider whose key was cleared must not resolve to a
// keyless DB cfg (which NewAdapters rejects) — it falls through to the env selection.
func TestEffectiveClearedKeyFallsThroughToEnv(t *testing.T) {
	envCfg := CapabilityConfig{Provider: "openai", APIKey: "env-key", Model: "env-model"}
	source := &RuntimeConfigSource{
		reader: fakeConfigReader{
			selections: map[string]fakeSelection{"llm": {provider: "openai", model: "gpt-x"}},
		},
		decrypter: plainDecrypter{},
		llmEnv:    envCfg,
	}

	cfg, fp, err := source.effective(context.Background(), "llm", source.llmEnv)
	if err != nil {
		t.Fatalf("effective failed: %v", err)
	}
	if cfg != envCfg {
		t.Fatalf("cfg = %+v, want env fall-through %+v", cfg, envCfg)
	}
	if want := fingerprint("env", envCfg); fp != want {
		t.Fatalf("fingerprint = %q, want env fingerprint %q (so cached env-built adapters are reused)", fp, want)
	}
}

// With no env fallback either, the cleared-key selection degrades all the way to the
// keyless mock: current() builds adapters instead of hard-failing every AI port.
func TestCurrentWithClearedKeyBuildsKeylessMock(t *testing.T) {
	source := &RuntimeConfigSource{
		reader: fakeConfigReader{
			selections: map[string]fakeSelection{
				"llm":       {provider: "openai", model: "gpt-x"},
				"embedding": {provider: "voyage", model: "voyage-x"},
			},
		},
		decrypter: plainDecrypter{},
	}
	resolving := &ResolvingAdapters{source: source, meter: NewMeter()}

	adapters, err := resolving.current(context.Background())
	if err != nil {
		t.Fatalf("current failed: %v", err)
	}
	if adapters.Mode != "llm=mock embedding=mock" {
		t.Fatalf("mode = %q, want llm=mock embedding=mock", adapters.Mode)
	}
}

// A key row that exists but cannot be decrypted (encryption-key drift, corruption) must
// stay a hard error — it never silently falls through to env/mock.
func TestEffectiveDecryptFailureIsHardError(t *testing.T) {
	driftErr := errors.New("secretbox: decrypt failed")
	source := &RuntimeConfigSource{
		reader: fakeConfigReader{
			selections: map[string]fakeSelection{"llm": {provider: "openai", model: "gpt-x"}},
			keys:       map[string][]byte{"openai": []byte("ciphertext")},
		},
		decrypter: failingDecrypter{err: driftErr},
		llmEnv:    CapabilityConfig{Provider: "openai", APIKey: "env-key"},
	}

	if _, _, err := source.effective(context.Background(), "llm", source.llmEnv); !errors.Is(err, driftErr) {
		t.Fatalf("err = %v, want the decrypt error surfaced (no fall-through)", err)
	}
}

// A present-but-unusable key row (empty ciphertext here; nil decrypter and empty plaintext
// take the same branch) is corruption/miswire — also a hard error, not a mock fall-through.
func TestEffectiveUnusableKeyRowIsHardError(t *testing.T) {
	source := &RuntimeConfigSource{
		reader: fakeConfigReader{
			selections: map[string]fakeSelection{"llm": {provider: "openai", model: "gpt-x"}},
			keys:       map[string][]byte{"openai": {}},
		},
		decrypter: plainDecrypter{},
	}

	_, _, err := source.effective(context.Background(), "llm", source.llmEnv)
	if err == nil || !strings.Contains(err.Error(), "no usable ciphertext") {
		t.Fatalf("err = %v, want unusable-key-row hard error", err)
	}
}

// A stable effective config reuses the cached built adapters; a changed selection or a
// key rotation changes the fingerprint and rebuilds. "testllm" registers a stub client so
// the keyed builds run without a vendor subpackage import.
func TestCurrentCachesOnStableConfigAndRebuildsOnChange(t *testing.T) {
	useTestRegistry(t)
	registerTestLLM(t, "testllm", stubLLM)
	reader := fakeConfigReader{
		selections: map[string]fakeSelection{"llm": {provider: "testllm", model: "m1"}},
		keys:       map[string][]byte{"testllm": []byte("key-1")},
	}
	source := &RuntimeConfigSource{reader: reader, decrypter: plainDecrypter{}}
	resolving := &ResolvingAdapters{source: source, meter: NewMeter()}
	ctx := context.Background()

	if _, err := resolving.current(ctx); err != nil {
		t.Fatalf("current(initial) failed: %v", err)
	}
	firstFP, firstBuilt := resolving.fp, resolving.built

	// Stable config → cached reuse (same built adapters, same fingerprint).
	if _, err := resolving.current(ctx); err != nil {
		t.Fatalf("current(stable) failed: %v", err)
	}
	if resolving.built != firstBuilt || resolving.fp != firstFP {
		t.Fatal("stable config rebuilt the adapters, want cached reuse")
	}

	// Key rotation → fingerprint change → rebuild.
	reader.keys["testllm"] = []byte("key-2")
	if _, err := resolving.current(ctx); err != nil {
		t.Fatalf("current(rotated key) failed: %v", err)
	}
	if resolving.built == firstBuilt || resolving.fp == firstFP {
		t.Fatal("key rotation did not rebuild the adapters")
	}
	rotatedFP, rotatedBuilt := resolving.fp, resolving.built

	// Selection change (model) → rebuild again.
	reader.selections["llm"] = fakeSelection{provider: "testllm", model: "m2"}
	if _, err := resolving.current(ctx); err != nil {
		t.Fatalf("current(changed model) failed: %v", err)
	}
	if resolving.built == rotatedBuilt || resolving.fp == rotatedFP {
		t.Fatal("selection change did not rebuild the adapters")
	}
}

type stubLLMClient struct{}

func (stubLLMClient) CompleteJSON(context.Context, LLMRequest) (LLMResponse, error) {
	return LLMResponse{JSON: []byte("{}")}, nil
}

// The happy path is unchanged: a keyed selection resolves to the DB config with the
// decrypted key and a DB fingerprint distinct from the env one.
func TestEffectiveKeyedSelectionResolvesDBConfig(t *testing.T) {
	envCfg := CapabilityConfig{Provider: "openai", APIKey: "env-key", Model: "env-model"}
	source := &RuntimeConfigSource{
		reader: fakeConfigReader{
			selections: map[string]fakeSelection{"llm": {provider: "anthropic", model: "claude-x"}},
			keys:       map[string][]byte{"anthropic": []byte("db-key")},
		},
		decrypter: plainDecrypter{},
		llmEnv:    envCfg,
	}

	cfg, fp, err := source.effective(context.Background(), "llm", source.llmEnv)
	if err != nil {
		t.Fatalf("effective failed: %v", err)
	}
	want := CapabilityConfig{Provider: "anthropic", APIKey: "db-key", Model: "claude-x"}
	if cfg != want {
		t.Fatalf("cfg = %+v, want DB config %+v", cfg, want)
	}
	if wantFP := fingerprint("db", want); fp != wantFP {
		t.Fatalf("fingerprint = %q, want db fingerprint %q", fp, wantFP)
	}
}

// recordingReader is a read-only ConfigReader that records every call, so a test can prove the
// preflight read the stored selection and nothing else (no key row, no write: AI-23, AI-24).
type recordingReader struct {
	fakeConfigReader
	calls []string
}

func (r *recordingReader) ReadCapabilityConfig(ctx context.Context, capability string) (string, string, bool, error) {
	r.calls = append(r.calls, "ReadCapabilityConfig:"+capability)
	return r.fakeConfigReader.ReadCapabilityConfig(ctx, capability)
}

func (r *recordingReader) ReadProviderKey(ctx context.Context, provider string) ([]byte, bool, error) {
	r.calls = append(r.calls, "ReadProviderKey:"+provider)
	return r.fakeConfigReader.ReadProviderKey(ctx, provider)
}

func envOf(values map[string]string) func(string) string {
	return func(name string) string { return values[name] }
}

var (
	fixedSet      = []string{"openrouter"}
	transitionSet = []string{"anthropic", "deepseek", "openrouter"}
)

func TestPreflightRefusesSelectionsTheRegistryNoLongerServes(t *testing.T) {
	for name, tc := range map[string]struct {
		registered []string
		stored     string
		env        map[string]string
		wantErr    bool
		mentions   []string
	}{
		"fixed: nothing stored, no env":      {registered: fixedSet},
		"fixed: stored registered provider":  {registered: fixedSet, stored: "OpenRouter"},
		"fixed: stored legacy provider":      {registered: fixedSet, stored: "deepseek", wantErr: true, mentions: []string{`"deepseek"`, `select provider "openrouter"`, "vendor/model"}},
		"fixed: env provider still set":      {registered: fixedSet, env: map[string]string{EnvLLMProvider: "openrouter"}, wantErr: true, mentions: []string{EnvLLMProvider, "no longer read"}},
		"fixed: key and model only":          {registered: fixedSet, env: map[string]string{EnvLLMAPIKey: "k", EnvLLMModel: "vendor/model"}},
		"transition: stored direct provider": {registered: transitionSet, stored: "deepseek"},
		"transition: stored dropped slot":    {registered: transitionSet, stored: "kimi", wantErr: true, mentions: []string{`"kimi"`, "[anthropic deepseek openrouter]"}},
		"transition: env inside the set":     {registered: transitionSet, env: map[string]string{EnvLLMProvider: " Anthropic "}},
		"transition: env outside the set":    {registered: transitionSet, env: map[string]string{EnvLLMProvider: "openai"}, wantErr: true, mentions: []string{`"openai"`}},
	} {
		t.Run(name, func(t *testing.T) {
			reader := &recordingReader{fakeConfigReader: fakeConfigReader{
				selections: map[string]fakeSelection{},
				keys:       map[string][]byte{"deepseek": []byte("old-key"), "kimi": []byte("old-key")},
			}}
			if tc.stored != "" {
				reader.selections["llm"] = fakeSelection{provider: tc.stored, model: "some-model"}
			}
			err := preflightLLM(context.Background(), reader, envOf(tc.env), tc.registered)
			if (err != nil) != tc.wantErr {
				t.Fatalf("err = %v, wantErr %v", err, tc.wantErr)
			}
			if tc.wantErr && !errors.Is(err, ErrLegacyLLMSelection) {
				t.Fatalf("err = %v, want ErrLegacyLLMSelection", err)
			}
			for _, want := range tc.mentions {
				if !strings.Contains(err.Error(), want) {
					t.Fatalf("err = %q, want it to mention %q", err, want)
				}
			}
			if len(reader.calls) != 1 || reader.calls[0] != "ReadCapabilityConfig:llm" {
				t.Fatalf("preflight calls = %v, want only the stored LLM selection read", reader.calls)
			}
		})
	}
}

func TestPreflightWithoutADatabaseChecksTheEnvOnly(t *testing.T) {
	if err := preflightLLM(context.Background(), nil, envOf(nil), fixedSet); err != nil {
		t.Fatalf("no reader, no env: %v", err)
	}
	err := preflightLLM(context.Background(), nil, envOf(map[string]string{EnvLLMProvider: "deepseek"}), fixedSet)
	if !errors.Is(err, ErrLegacyLLMSelection) {
		t.Fatalf("no reader, legacy env = %v, want ErrLegacyLLMSelection", err)
	}
}

func TestPreflightSurfacesAStoredSelectionReadFailure(t *testing.T) {
	broken := errors.New("db down")
	err := preflightLLM(context.Background(), failingReader{err: broken}, envOf(nil), fixedSet)
	if !errors.Is(err, broken) {
		t.Fatalf("err = %v, want the read failure", err)
	}
}

type failingReader struct{ err error }

func (f failingReader) ReadCapabilityConfig(context.Context, string) (string, string, bool, error) {
	return "", "", false, f.err
}

func (f failingReader) ReadProviderKey(context.Context, string) ([]byte, bool, error) {
	return nil, false, f.err
}

// With one registered LLM provider the env names no provider: a key resolves to the implied one,
// no key stays the keyless mock, and a stray COSIMOSI_LLM_PROVIDER is ignored (the preflight refuses
// it). The transition set reads the env provider as before (AI-14, AI-41).
func TestLLMEnvConfigImpliesTheSoleRegisteredProvider(t *testing.T) {
	keyed := map[string]string{EnvLLMProvider: "deepseek", EnvLLMAPIKey: " k ", EnvLLMModel: " vendor/model "}
	if got, want := llmEnvConfig(envOf(keyed), fixedSet), (CapabilityConfig{Provider: "openrouter", APIKey: "k", Model: "vendor/model"}); got != want {
		t.Fatalf("fixed keyed = %+v, want %+v", got, want)
	}
	if got := llmEnvConfig(envOf(map[string]string{EnvLLMModel: "vendor/model"}), fixedSet); got.Provider != "" {
		t.Fatalf("fixed keyless = %+v, want no provider so the mock serves", got)
	}
	if got, want := llmEnvConfig(envOf(keyed), transitionSet), (CapabilityConfig{Provider: "deepseek", APIKey: "k", Model: "vendor/model"}); got != want {
		t.Fatalf("transition = %+v, want %+v", got, want)
	}
}

// Through the resolving adapters, a fixed-identity env key builds the implied provider, a key
// rotation rebuilds, and clearing the stored key degrades the DB selection to env → mock.
func TestFixedIdentityResolvesEnvRotatesAndDegradesToMock(t *testing.T) {
	useTestRegistry(t)
	registerTestLLM(t, "testllm", stubLLM)
	t.Setenv(EnvLLMProvider, "")
	t.Setenv(EnvLLMAPIKey, "")
	t.Setenv(EnvLLMModel, "")
	t.Setenv(EnvEmbeddingProvider, "")
	t.Setenv(EnvEmbeddingAPIKey, "")

	reader := fakeConfigReader{
		selections: map[string]fakeSelection{"llm": {provider: "testllm", model: "m1"}},
		keys:       map[string][]byte{"testllm": []byte("key-1")},
	}
	resolving := &ResolvingAdapters{source: NewRuntimeConfigSource(reader, plainDecrypter{}), meter: NewMeter()}
	ctx := context.Background()
	built, err := resolving.current(ctx)
	if err != nil || built.Mode != "llm=testllm embedding=mock" {
		t.Fatalf("stored selection = %q, %v", built.Mode, err)
	}
	firstFP := resolving.fp

	reader.keys["testllm"] = []byte("key-2")
	if _, err := resolving.current(ctx); err != nil || resolving.fp == firstFP {
		t.Fatalf("key rotation did not rebuild (err %v)", err)
	}

	delete(reader.keys, "testllm")
	built, err = resolving.current(ctx)
	if err != nil || built.Mode != "llm=mock embedding=mock" {
		t.Fatalf("cleared key = %q, %v; want the keyless mock", built.Mode, err)
	}

	t.Setenv(EnvLLMAPIKey, "env-key")
	envSource := NewRuntimeConfigSource(fakeConfigReader{}, plainDecrypter{})
	if envSource.llmEnv.Provider != "testllm" || envSource.llmEnv.APIKey != "env-key" {
		t.Fatalf("env snapshot = %+v, want the implied provider", envSource.llmEnv)
	}
	adapters, err := NewAdaptersFromEnv(FactoryOptions{})
	if err != nil || adapters.Mode != "llm=testllm embedding=mock" {
		t.Fatalf("NewAdaptersFromEnv = %q, %v; want the implied provider", adapters.Mode, err)
	}
}
