package admin

import (
	"bytes"
	"context"
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/cosimosi/api/internal/platform/secretbox"
	"github.com/cosimosi/api/internal/platform/values"
)

// --- fakes for the consumer-owned ports ------------------------------------------------------

type fakeStore struct {
	promoted map[string]PromotedAdmin
	grants   []TwinkleGrant
	audits   []AuditEntry
	configs  map[AICapability]*StoredCapabilityConfig
	keys     map[string]*StoredProviderKey
}

func newFakeStore() *fakeStore {
	return &fakeStore{
		promoted: map[string]PromotedAdmin{},
		configs:  map[AICapability]*StoredCapabilityConfig{},
		keys:     map[string]*StoredProviderKey{},
	}
}

func (s *fakeStore) IsPromoted(_ context.Context, userID string) (bool, error) {
	_, ok := s.promoted[userID]
	return ok, nil
}
func (s *fakeStore) ListPromoted(context.Context) ([]PromotedAdmin, error) {
	out := make([]PromotedAdmin, 0, len(s.promoted))
	for _, p := range s.promoted {
		out = append(out, p)
	}
	return out, nil
}
func (s *fakeStore) Promote(_ context.Context, userID string, grantedBy string, audit AuditEntry) error {
	s.promoted[userID] = PromotedAdmin{UserID: userID, GrantedBy: grantedBy}
	s.audits = append(s.audits, audit)
	return nil
}
func (s *fakeStore) Revoke(_ context.Context, userID string, audit AuditEntry) (bool, error) {
	_, ok := s.promoted[userID]
	delete(s.promoted, userID)
	s.audits = append(s.audits, audit)
	return ok, nil
}
func (s *fakeStore) RecordGrant(_ context.Context, grant TwinkleGrant, audit AuditEntry) (bool, error) {
	for _, g := range s.grants {
		if g.ID == grant.ID {
			return false, nil // idempotent replay
		}
	}
	s.grants = append(s.grants, grant)
	s.audits = append(s.audits, audit)
	return true, nil
}
func (s *fakeStore) GetGrant(_ context.Context, grantID string) (*TwinkleGrant, error) {
	for _, g := range s.grants {
		if g.ID == grantID {
			grant := g
			return &grant, nil
		}
	}
	return nil, nil
}
func (s *fakeStore) ListGrants(context.Context, int, int) ([]TwinkleGrant, bool, error) {
	return s.grants, false, nil
}
func (s *fakeStore) GetCapabilityConfig(_ context.Context, capability AICapability) (*StoredCapabilityConfig, error) {
	return s.configs[capability], nil
}
func (s *fakeStore) UpsertCapabilityConfig(_ context.Context, cfg StoredCapabilityConfig, audit AuditEntry) error {
	stored := cfg
	s.configs[cfg.Capability] = &stored
	s.audits = append(s.audits, audit)
	return nil
}
func (s *fakeStore) GetProviderKey(_ context.Context, provider string) (*StoredProviderKey, error) {
	return s.keys[provider], nil
}
func (s *fakeStore) ListProviderKeys(context.Context) ([]StoredProviderKey, error) {
	out := make([]StoredProviderKey, 0, len(s.keys))
	for _, k := range s.keys {
		out = append(out, *k)
	}
	return out, nil
}
func (s *fakeStore) UpsertProviderKey(_ context.Context, key StoredProviderKey, audit AuditEntry) error {
	stored := key
	s.keys[key.Provider] = &stored
	s.audits = append(s.audits, audit)
	return nil
}
func (s *fakeStore) DeleteProviderKey(_ context.Context, provider string, audit AuditEntry) (bool, error) {
	_, ok := s.keys[provider]
	delete(s.keys, provider)
	s.audits = append(s.audits, audit)
	return ok, nil
}

type fakeDirectory struct {
	accounts map[string]DirectoryAccount
}

// ListUserPage serves every account on the first page, which is the whole directory in a test.
func (d fakeDirectory) ListUserPage(_ context.Context, page int, _ int) ([]DirectoryAccount, error) {
	if page > 0 {
		return nil, nil
	}
	out := make([]DirectoryAccount, 0, len(d.accounts))
	for _, a := range d.accounts {
		out = append(out, a)
	}
	return out, nil
}

type recordingDirectory struct{ pageSize int }

func (d *recordingDirectory) ListUserPage(_ context.Context, _ int, pageSize int) ([]DirectoryAccount, error) {
	d.pageSize = pageSize
	return nil, nil
}

func (*recordingDirectory) EmailFor(context.Context, string) (string, error) { return "", nil }
func (d fakeDirectory) EmailFor(_ context.Context, userID string) (string, error) {
	if a, ok := d.accounts[userID]; ok {
		return a.Email, nil
	}
	return "", nil
}

type fakeGranter struct {
	granted      map[string]int
	deduped      map[string]struct{}
	calls        int
	balanceCalls int
	balanceIDs   []string
}

func (g *fakeGranter) Balances(_ context.Context, userIDs []string) (map[string]Balance, error) {
	g.balanceCalls++
	g.balanceIDs = append([]string(nil), userIDs...)
	balances := make(map[string]Balance, len(userIDs))
	for _, userID := range userIDs {
		balances[userID] = Balance{Small: 100, General: 0, Total: 100}
	}
	return balances, nil
}

// Grant mirrors the real twinkle earn's per-(user, grant id) dedup, so the idempotency tests
// can fail if a replay reaches the credit twice.
func (g *fakeGranter) Grant(_ context.Context, targetUserID string, amount int, grantID string) (int, error) {
	g.calls++
	if g.granted == nil {
		g.granted = map[string]int{}
		g.deduped = map[string]struct{}{}
	}
	dedup := targetUserID + "\x00" + grantID
	if _, seen := g.deduped[dedup]; !seen {
		g.deduped[dedup] = struct{}{}
		g.granted[targetUserID] += amount
	}
	return g.granted[targetUserID], nil
}

type fakeStats struct {
	calls   int
	userIDs []string
}

func (f *fakeStats) Counts(_ context.Context, userIDs []string) (map[string]Stats, error) {
	f.calls++
	f.userIDs = append([]string(nil), userIDs...)
	stats := make(map[string]Stats, len(userIDs))
	for _, userID := range userIDs {
		stats[userID] = Stats{DiaryCount: 2, EpisodicMemoryCount: 5}
	}
	return stats, nil
}

type fakeUsage struct{}

func (fakeUsage) Usage(context.Context) (AIUsage, error) { return AIUsage{}, nil }

type fakeJobs struct{}

func (fakeJobs) Health(context.Context) (JobHealth, error) { return JobHealth{}, nil }

type fakeCipher struct{}

func (fakeCipher) Encrypt(plaintext []byte) ([]byte, error) {
	return append([]byte("enc:"), plaintext...), nil
}
func (fakeCipher) Hint(string) string { return "…test" }

// fakeCatalog: openai + anthropic are the known slots; both implemented; openai supports both
// capabilities, anthropic LLM only (mirrors the real shape — no embedding for anthropic).
type fakeCatalog struct{}

func (fakeCatalog) Slots() []string { return []string{"openai", "anthropic"} }
func (fakeCatalog) SupportsLLM(p string) bool {
	return p == "openai" || p == "anthropic"
}
func (fakeCatalog) SupportsEmbedding(p string) bool    { return p == "openai" }
func (fakeCatalog) ImplementedLLM(p string) bool       { return p == "openai" || p == "anthropic" }
func (fakeCatalog) ImplementedEmbedding(p string) bool { return p == "openai" }
func (fakeCatalog) ModelPolicy(c AICapability) ModelPolicy {
	if c == CapabilityEmbedding {
		return ModelPolicyAdvisory
	}
	return ModelPolicyCurated
}

// fakeModels records the port call and answers a fixed list (or the configured error).
type fakeModels struct {
	models []ProviderModel
	err    error
	calls  []string
}

func (f *fakeModels) ListModels(_ context.Context, capability AICapability, provider string) ([]ProviderModel, error) {
	f.calls = append(f.calls, string(capability)+"/"+provider)
	if f.err != nil {
		return nil, f.err
	}
	return f.models, nil
}

func newTestService(t *testing.T, store Store, deps func(*ServiceDeps)) *Service {
	t.Helper()
	d := ServiceDeps{
		Store:     store,
		Directory: fakeDirectory{accounts: map[string]DirectoryAccount{}},
		Twinkle:   &fakeGranter{},
		MemStats:  &fakeStats{},
		Usage:     fakeUsage{},
		Jobs:      fakeJobs{},
		Cipher:    fakeCipher{},
		Catalog:   fakeCatalog{},
		Models:    &fakeModels{},
		EnvConfig: unsetEnvConfig{},
		NewID:     func() string { return "id-1" },
	}
	if deps != nil {
		deps(&d)
	}
	svc, err := NewService(d)
	if err != nil {
		t.Fatalf("NewService: %v", err)
	}
	return svc
}

// --- tests -----------------------------------------------------------------------------------

func TestIsAdminUnionOfSeedAndPromoted(t *testing.T) {
	store := newFakeStore()
	store.promoted["promoted-user"] = PromotedAdmin{UserID: "promoted-user"}
	svc := newTestService(t, store, func(d *ServiceDeps) {
		d.SeedAdmins = "seed-user, admin@example.com"
		d.Directory = fakeDirectory{accounts: map[string]DirectoryAccount{
			"email-user": {UserID: "email-user", Email: "admin@example.com"},
		}}
	})
	ctx := context.Background()
	cases := map[string]bool{
		"seed-user":     true, // env-seed id
		"email-user":    true, // env-seed email resolved via directory
		"promoted-user": true, // DB-promoted
		"nobody":        false,
	}
	for userID, want := range cases {
		got, err := svc.IsAdmin(ctx, userID)
		if err != nil {
			t.Fatalf("IsAdmin(%s): %v", userID, err)
		}
		if got != want {
			t.Errorf("IsAdmin(%s) = %v, want %v", userID, got, want)
		}
	}
}

func TestDevModeMakesEveryoneAdmin(t *testing.T) {
	svc := newTestService(t, newFakeStore(), func(d *ServiceDeps) { d.DevMode = true })
	got, err := svc.IsAdmin(context.Background(), "any-user")
	if err != nil || !got {
		t.Fatalf("dev mode IsAdmin(any) = %v, %v; want true, nil", got, err)
	}
}

func TestListUsersBatchesPageEnrichmentOnce(t *testing.T) {
	accounts := make(map[string]DirectoryAccount, values.AdminUserListPageSize)
	for i := range values.AdminUserListPageSize {
		userID := "user-" + itoa(i)
		accounts[userID] = DirectoryAccount{UserID: userID, Email: userID + "@example.com"}
	}
	granter := &fakeGranter{}
	stats := &fakeStats{}
	svc := newTestService(t, newFakeStore(), func(d *ServiceDeps) {
		d.Directory = fakeDirectory{accounts: accounts}
		d.Twinkle = granter
		d.MemStats = stats
	})

	page, err := svc.ListUsers(context.Background(), 0, values.AdminUserListPageSize, "")
	if err != nil {
		t.Fatalf("ListUsers: %v", err)
	}
	if len(page.Users) != values.AdminUserListPageSize {
		t.Fatalf("users = %d, want %d", len(page.Users), values.AdminUserListPageSize)
	}
	if granter.balanceCalls != 1 || stats.calls != 1 {
		t.Fatalf("batch calls = balances %d, counts %d; want 1/1 for a page of %d",
			granter.balanceCalls, stats.calls, values.AdminUserListPageSize)
	}
	if len(granter.balanceIDs) != values.AdminUserListPageSize || len(stats.userIDs) != values.AdminUserListPageSize {
		t.Fatalf("batch sizes = balances %d, counts %d; want %d",
			len(granter.balanceIDs), len(stats.userIDs), values.AdminUserListPageSize)
	}
	for _, user := range page.Users {
		if user.Balance.Total != 100 || user.DiaryCount != 2 || user.EpisodicMemoryCount != 5 {
			t.Fatalf("user enrichment = %+v", user)
		}
	}
}

func TestListUsersClampsOversizedPageBeforeDirectoryAllocation(t *testing.T) {
	directory := &recordingDirectory{}
	svc := newTestService(t, newFakeStore(), func(d *ServiceDeps) { d.Directory = directory })
	if _, err := svc.ListUsers(context.Background(), 0, values.AdminUserListPageSize+1, ""); err != nil {
		t.Fatalf("ListUsers: %v", err)
	}
	if directory.pageSize != values.AdminUserListPageSize {
		t.Fatalf("directory page size = %d, want configured ceiling %d", directory.pageSize, values.AdminUserListPageSize)
	}
}

func TestRevokeSeedAdminIsRefused(t *testing.T) {
	store := newFakeStore()
	svc := newTestService(t, store, func(d *ServiceDeps) { d.SeedAdmins = "seed-user" })
	if _, err := svc.RevokeAdmin(context.Background(), "actor", "seed-user"); !errors.Is(err, ErrSeedAdminUndemotable) {
		t.Fatalf("RevokeAdmin(seed) err = %v, want ErrSeedAdminUndemotable", err)
	}
}

// A seed admin identified by EMAIL in ADMIN_USER_IDS is as undemotable as an id seed: a revoke
// targeting their resolved uuid is refused, and the response reports isAdmin=true, not a
// misleading false.
func TestRevokeSeedAdminByEmailIsRefused(t *testing.T) {
	store := newFakeStore()
	svc := newTestService(t, store, func(d *ServiceDeps) {
		d.SeedAdmins = "admin@example.com"
		d.Directory = fakeDirectory{accounts: map[string]DirectoryAccount{
			"email-user": {UserID: "email-user", Email: "Admin@Example.com"},
		}}
	})
	isAdmin, err := svc.RevokeAdmin(context.Background(), "actor", "email-user")
	if !errors.Is(err, ErrSeedAdminUndemotable) {
		t.Fatalf("RevokeAdmin(email seed) err = %v, want ErrSeedAdminUndemotable", err)
	}
	if !isAdmin {
		t.Error("RevokeAdmin(email seed) reported isAdmin=false for a still-admin seed")
	}
	// A non-seed user is still revocable when email seeds exist.
	if _, err := svc.RevokeAdmin(context.Background(), "actor", "plain-user"); err != nil {
		t.Fatalf("RevokeAdmin(non-seed) err = %v, want nil", err)
	}
}

// When email seeds exist and the directory lookup fails, the revoke fails CLOSED: nothing is
// deleted, no revoke_admin audit is written, and no misleading isAdmin=false is returned.
func TestRevokeAdminFailsClosedOnDirectoryError(t *testing.T) {
	store := newFakeStore()
	store.promoted["email-user"] = PromotedAdmin{UserID: "email-user"}
	svc := newTestService(t, store, func(d *ServiceDeps) {
		d.SeedAdmins = "admin@example.com"
		d.Directory = failingDirectory{}
	})
	if _, err := svc.RevokeAdmin(context.Background(), "actor", "email-user"); err == nil {
		t.Fatal("RevokeAdmin with a failing directory succeeded, want an error")
	}
	if _, stillPromoted := store.promoted["email-user"]; !stillPromoted {
		t.Error("revoke proceeded despite the directory failure")
	}
	if len(store.audits) != 0 {
		t.Errorf("audit rows = %d, want 0 (no revoke happened)", len(store.audits))
	}
}

type failingDirectory struct{}

func (failingDirectory) ListUserPage(context.Context, int, int) ([]DirectoryAccount, error) {
	return nil, errors.New("directory down")
}
func (failingDirectory) EmailFor(context.Context, string) (string, error) {
	return "", errors.New("directory down")
}

func TestGrantStardustCapAndIdempotency(t *testing.T) {
	store := newFakeStore()
	granter := &fakeGranter{}
	svc := newTestService(t, store, func(d *ServiceDeps) { d.Twinkle = granter })
	ctx := context.Background()

	if _, err := svc.GrantStardust(ctx, "actor", GrantInput{UserID: "u1", Amount: 0, Note: "", GrantID: ""}); !errors.Is(err, ErrGrantAmountRange) {
		t.Fatalf("zero amount err = %v, want ErrGrantAmountRange", err)
	}
	if _, err := svc.GrantStardust(ctx, "actor", GrantInput{UserID: "u1", Amount: values.TwinkleAdminGrantMax + 1, Note: "", GrantID: ""}); !errors.Is(err, ErrGrantAmountRange) {
		t.Fatalf("over-cap amount err = %v, want ErrGrantAmountRange", err)
	}
	// An empty grant id is refused, never auto-minted: the money-path idempotency is
	// server-enforced, and no credit happens on the refused call.
	if _, err := svc.GrantStardust(ctx, "actor", GrantInput{UserID: "u1", Amount: 50, Note: "", GrantID: "  "}); !errors.Is(err, ErrGrantIDRequired) {
		t.Fatalf("empty grant id err = %v, want ErrGrantIDRequired", err)
	}
	if granter.calls != 0 {
		t.Fatalf("granter called %d times before a valid grant id, want 0", granter.calls)
	}
	total, err := svc.GrantStardust(ctx, "actor", GrantInput{UserID: "u1", Amount: 50, Note: "gift", GrantID: "grant-1"})
	if err != nil {
		t.Fatalf("GrantStardust: %v", err)
	}
	if total != 50 {
		t.Errorf("total = %d, want 50", total)
	}
	// A replay with the same grant id records no second grant row AND credits nothing twice.
	replayTotal, err := svc.GrantStardust(ctx, "actor", GrantInput{UserID: "u1", Amount: 50, Note: "gift", GrantID: "grant-1"})
	if err != nil {
		t.Fatalf("replay: %v", err)
	}
	if replayTotal != 50 || granter.granted["u1"] != 50 {
		t.Errorf("replay credited again: total=%d granted=%d, want 50/50", replayTotal, granter.granted["u1"])
	}
	if len(store.grants) != 1 {
		t.Errorf("grants recorded = %d, want 1 (idempotent)", len(store.grants))
	}
	if len(store.audits) == 0 {
		t.Error("expected an audit row for the grant")
	}
	// The same grant id for a DIFFERENT grant (other user or amount) is refused before any
	// credit — the id is the idempotency key of one logical grant, never reusable.
	callsBefore := granter.calls
	if _, err := svc.GrantStardust(ctx, "actor", GrantInput{UserID: "u2", Amount: 50, Note: "", GrantID: "grant-1"}); !errors.Is(err, ErrGrantIDConflict) {
		t.Fatalf("cross-user id reuse err = %v, want ErrGrantIDConflict", err)
	}
	if _, err := svc.GrantStardust(ctx, "actor", GrantInput{UserID: "u1", Amount: 60, Note: "", GrantID: "grant-1"}); !errors.Is(err, ErrGrantIDConflict) {
		t.Fatalf("changed-amount id reuse err = %v, want ErrGrantIDConflict", err)
	}
	if granter.calls != callsBefore || granter.granted["u2"] != 0 {
		t.Errorf("a refused id reuse still reached the credit (calls %d→%d, u2=%d)", callsBefore, granter.calls, granter.granted["u2"])
	}
}

func TestSetProviderKeyEncryptsAndMasks(t *testing.T) {
	store := newFakeStore()
	svc := newTestService(t, store, nil)
	ctx := context.Background()
	key := "sk-secret"

	// Unknown provider slot is refused.
	if _, err := svc.SetProviderKey(ctx, "actor", "bogus", key); !errors.Is(err, ErrUnknownProvider) {
		t.Fatalf("unknown provider err = %v, want ErrUnknownProvider", err)
	}
	info, err := svc.SetProviderKey(ctx, "actor", "openai", key)
	if err != nil {
		t.Fatalf("SetProviderKey: %v", err)
	}
	if !info.KeySet || info.KeyHint == key {
		t.Errorf("key leaked: keySet=%v hint=%q", info.KeySet, info.KeyHint)
	}
	stored := store.keys["openai"]
	if stored == nil || string(stored.APIKeyEncrypted) == key {
		t.Error("stored key must be encrypted at rest, never plaintext")
	}
	// ListProviderKeys masks too and reports capability support.
	list, err := svc.ListProviderKeys(ctx)
	if err != nil {
		t.Fatalf("ListProviderKeys: %v", err)
	}
	for _, p := range list {
		if p.KeyHint == key {
			t.Error("ListProviderKeys returned the plaintext key")
		}
	}
}

// The hint SHAPE is asserted with the real secretbox cipher (the fakeCipher's constant hint
// can never equal the key, so the fake-based assertion cannot fail if masking breaks).
func TestSetProviderKeyHintShapeWithRealCipher(t *testing.T) {
	box, err := secretbox.New(bytes.Repeat([]byte{7}, 32))
	if err != nil {
		t.Fatalf("secretbox.New: %v", err)
	}
	store := newFakeStore()
	svc := newTestService(t, store, func(d *ServiceDeps) { d.Cipher = box })
	key := "sk-live-abcdefgh"

	info, err := svc.SetProviderKey(context.Background(), "actor", "openai", key)
	if err != nil {
		t.Fatalf("SetProviderKey: %v", err)
	}
	if info.KeyHint != secretbox.Hint(key) {
		t.Errorf("hint = %q, want the real masked hint %q", info.KeyHint, secretbox.Hint(key))
	}
	if !strings.HasPrefix(info.KeyHint, "…") || strings.Contains(info.KeyHint, key) || len(info.KeyHint) >= len(key) {
		t.Errorf("hint %q is not a short masked tail of the key", info.KeyHint)
	}
	if stored := store.keys["openai"]; stored == nil || bytes.Contains(stored.APIKeyEncrypted, []byte(key)) {
		t.Error("stored ciphertext must not embed the plaintext key")
	}
}

func TestSetAIConfigRequiresSupportKeyAndImplementation(t *testing.T) {
	store := newFakeStore()
	models := &fakeModels{models: []ProviderModel{{ID: "gpt"}}}
	svc := newTestService(t, store, func(d *ServiceDeps) { d.Models = models })
	ctx := context.Background()

	// No key yet → refused.
	if _, err := svc.SetAIConfig(ctx, "actor", CapabilityLLM, "openai", "gpt"); !errors.Is(err, ErrProviderKeyMissing) {
		t.Fatalf("no-key err = %v, want ErrProviderKeyMissing", err)
	}
	if _, err := svc.SetProviderKey(ctx, "actor", "openai", "sk"); err != nil {
		t.Fatalf("SetProviderKey: %v", err)
	}
	if _, err := svc.SetProviderKey(ctx, "actor", "anthropic", "sk"); err != nil {
		t.Fatalf("SetProviderKey: %v", err)
	}
	// anthropic has a key but does not support embedding → capability mismatch.
	if _, err := svc.SetAIConfig(ctx, "actor", CapabilityEmbedding, "anthropic", "m"); !errors.Is(err, ErrProviderCapabilityMismatch) {
		t.Fatalf("embedding-on-anthropic err = %v, want ErrProviderCapabilityMismatch", err)
	}
	// openai LLM with a key + support + implemented → ok.
	sel, err := svc.SetAIConfig(ctx, "actor", CapabilityLLM, "openai", "gpt")
	if err != nil {
		t.Fatalf("SetAIConfig: %v", err)
	}
	if sel.Provider != "openai" || sel.Source != "db" {
		t.Errorf("selection = %+v, want openai/db", sel)
	}
}

// ListProviderModels runs the same eligibility chain as SetAIConfig before touching the port, and
// the port error passes through untranslated (the rpc edge maps ErrModelListingUnavailable).
func TestListProviderModelsGatesLikeSetAIConfigThenDelegates(t *testing.T) {
	store := newFakeStore()
	models := &fakeModels{models: []ProviderModel{{ID: "gpt-a"}, {ID: "gpt-b", DisplayName: "GPT B"}}}
	svc := newTestService(t, store, func(d *ServiceDeps) { d.Models = models })
	ctx := context.Background()

	if _, err := svc.ListProviderModels(ctx, "video", "openai"); !errors.Is(err, ErrUnknownCapability) {
		t.Fatalf("unknown-capability err = %v, want ErrUnknownCapability", err)
	}
	if _, err := svc.ListProviderModels(ctx, CapabilityLLM, "nope"); !errors.Is(err, ErrUnknownProvider) {
		t.Fatalf("unknown-provider err = %v, want ErrUnknownProvider", err)
	}
	if _, err := svc.ListProviderModels(ctx, CapabilityEmbedding, "anthropic"); !errors.Is(err, ErrProviderCapabilityMismatch) {
		t.Fatalf("embedding-on-anthropic err = %v, want ErrProviderCapabilityMismatch", err)
	}
	if _, err := svc.ListProviderModels(ctx, CapabilityLLM, "openai"); !errors.Is(err, ErrProviderKeyMissing) {
		t.Fatalf("no-key err = %v, want ErrProviderKeyMissing", err)
	}
	if len(models.calls) != 0 {
		t.Fatalf("port was called %v times before eligibility passed", models.calls)
	}

	if _, err := svc.SetProviderKey(ctx, "actor", "openai", "sk"); err != nil {
		t.Fatalf("SetProviderKey: %v", err)
	}
	got, err := svc.ListProviderModels(ctx, CapabilityLLM, " OpenAI ")
	if err != nil {
		t.Fatalf("ListProviderModels: %v", err)
	}
	if len(got) != 2 || got[0].ID != "gpt-a" || got[1].DisplayName != "GPT B" {
		t.Errorf("models = %+v, want the port's list", got)
	}
	if len(models.calls) != 1 || models.calls[0] != "llm/openai" {
		t.Errorf("port calls = %v, want normalized [llm/openai]", models.calls)
	}

	models.err = ErrModelListingUnavailable
	if _, err := svc.ListProviderModels(ctx, CapabilityLLM, "openai"); !errors.Is(err, ErrModelListingUnavailable) {
		t.Fatalf("vendor-failure err = %v, want ErrModelListingUnavailable", err)
	}
}

// unsetEnvConfig is the environment with no AI provider configured.
type unsetEnvConfig struct{}

func (unsetEnvConfig) EnvConfig(AICapability) (provider, model string, keySet bool) {
	return "", "", false
}

func TestNewServiceRefusesMissingEnvConfig(t *testing.T) {
	t.Parallel()
	_, err := NewService(ServiceDeps{
		Store:     &fakeStore{},
		Directory: fakeDirectory{accounts: map[string]DirectoryAccount{}},
		Twinkle:   &fakeGranter{},
		MemStats:  &fakeStats{},
		Usage:     fakeUsage{},
		Jobs:      fakeJobs{},
		Cipher:    fakeCipher{},
		Catalog:   fakeCatalog{},
		Models:    &fakeModels{},
	})
	if !errors.Is(err, ErrEnvConfigRequired) {
		t.Fatalf("NewService without EnvConfig err = %v, want ErrEnvConfigRequired", err)
	}
}

// policyCatalog serves each capability from its own providers under a configurable policy, so one
// table can run with the policies swapped and prove the rule follows the policy, never the
// capability or a provider name.
type policyCatalog struct {
	llm, embedding             []string
	llmPolicy, embeddingPolicy ModelPolicy
}

func (c policyCatalog) Slots() []string                    { return append(append([]string{}, c.llm...), c.embedding...) }
func (c policyCatalog) SupportsLLM(p string) bool          { return slices.Contains(c.llm, p) }
func (c policyCatalog) SupportsEmbedding(p string) bool    { return slices.Contains(c.embedding, p) }
func (c policyCatalog) ImplementedLLM(p string) bool       { return slices.Contains(c.llm, p) }
func (c policyCatalog) ImplementedEmbedding(p string) bool { return slices.Contains(c.embedding, p) }
func (c policyCatalog) ModelPolicy(capability AICapability) ModelPolicy {
	if capability == CapabilityEmbedding {
		return c.embeddingPolicy
	}
	return c.llmPolicy
}

func TestSetAIConfigAppliesTheCapabilityModelPolicy(t *testing.T) {
	listed := []ProviderModel{{ID: "vendor/approved"}, {ID: "vendor/other"}}
	type outcome struct {
		err       error
		provider  string
		listCalls int
	}
	cases := []struct {
		name     string
		curated  bool
		provider string
		model    string
		listing  []ProviderModel
		listErr  error
		want     outcome
	}{
		{name: "curated: listed model saved", curated: true, provider: "p1", model: "vendor/approved", listing: listed, want: outcome{provider: "p1", listCalls: 1}},
		{name: "curated: empty provider takes the sole provider", curated: true, model: " vendor/other ", listing: listed, want: outcome{provider: "p1", listCalls: 1}},
		{name: "curated: empty model", curated: true, provider: "p1", listing: listed, want: outcome{err: ErrModelRequired}},
		{name: "curated: unlisted model", curated: true, provider: "p1", model: "vendor/custom", listing: listed, want: outcome{err: ErrModelNotCurated, listCalls: 1}},
		{name: "curated: listing differs only in case", curated: true, provider: "p1", model: "Vendor/Approved", listing: listed, want: outcome{err: ErrModelNotCurated, listCalls: 1}},
		{name: "curated: empty listing", curated: true, provider: "p1", model: "vendor/approved", want: outcome{err: ErrModelNotCurated, listCalls: 1}},
		{name: "curated: listing outage", curated: true, provider: "p1", model: "vendor/approved", listErr: ErrModelListingUnavailable, want: outcome{err: ErrModelListingUnavailable, listCalls: 1}},
		{name: "advisory: any model saved unlisted", provider: "p1", model: "vendor/custom", listErr: ErrModelListingUnavailable, want: outcome{provider: "p1"}},
		{name: "advisory: empty model saved", provider: "p1", listErr: ErrModelListingUnavailable, want: outcome{provider: "p1"}},
		{name: "advisory: empty provider still required", model: "vendor/custom", want: outcome{err: ErrProviderRequired}},
	}
	for _, capability := range []AICapability{CapabilityLLM, CapabilityEmbedding} {
		for _, tc := range cases {
			t.Run(string(capability)+"/"+tc.name, func(t *testing.T) {
				policy, other := ModelPolicyAdvisory, ModelPolicyCurated
				if tc.curated {
					policy, other = ModelPolicyCurated, ModelPolicyAdvisory
				}
				// The capability under test has policy; the other capability has the opposite one
				// and its own provider, so a leak in either direction changes the outcome.
				catalog := policyCatalog{llm: []string{"p1"}, embedding: []string{"e1"}, llmPolicy: policy, embeddingPolicy: other}
				if capability == CapabilityEmbedding {
					catalog = policyCatalog{llm: []string{"e1"}, embedding: []string{"p1"}, llmPolicy: other, embeddingPolicy: policy}
				}
				store := newFakeStore()
				store.keys["p1"] = &StoredProviderKey{Provider: "p1"}
				store.keys["e1"] = &StoredProviderKey{Provider: "e1"}
				models := &fakeModels{models: tc.listing, err: tc.listErr}
				svc := newTestService(t, store, func(d *ServiceDeps) {
					d.Catalog = catalog
					d.Models = models
				})

				sel, err := svc.SetAIConfig(context.Background(), "actor", capability, tc.provider, tc.model)
				if !errors.Is(err, tc.want.err) || (tc.want.err == nil && err != nil) {
					t.Fatalf("err = %v, want %v", err, tc.want.err)
				}
				if len(models.calls) != tc.want.listCalls {
					t.Fatalf("listing calls = %v, want %d", models.calls, tc.want.listCalls)
				}
				if tc.want.err != nil {
					if len(store.configs) != 0 || len(store.audits) != 0 {
						t.Fatalf("a refusal stored %v or audited %v", store.configs, store.audits)
					}
					return
				}
				if sel.Provider != tc.want.provider || store.configs[capability] == nil || len(store.audits) != 1 {
					t.Fatalf("selection = %+v, stored = %+v, audits = %d", sel, store.configs[capability], len(store.audits))
				}
			})
		}
	}
}

// With several selectable providers a curated capability has no implied identity: the provider
// must be named.
func TestSetAIConfigNeedsAProviderWhenSeveralServeACuratedCapability(t *testing.T) {
	store := newFakeStore()
	svc := newTestService(t, store, func(d *ServiceDeps) {
		d.Catalog = policyCatalog{llm: []string{"p1", "p2"}, llmPolicy: ModelPolicyCurated, embeddingPolicy: ModelPolicyAdvisory}
		d.Models = &fakeModels{models: []ProviderModel{{ID: "vendor/approved"}}}
	})
	if _, err := svc.SetAIConfig(context.Background(), "actor", CapabilityLLM, "", "vendor/approved"); !errors.Is(err, ErrProviderRequired) {
		t.Fatalf("err = %v, want ErrProviderRequired", err)
	}
}
