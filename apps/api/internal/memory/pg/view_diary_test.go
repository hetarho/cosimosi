package pg

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/cosimosi/api/internal/memory"
	"github.com/cosimosi/api/internal/platform"
)

// recordingEconomy captures the spends a transaction makes; the ledger price itself is asserted at
// the composition root, which is the only place that sees both contexts.
type recordingEconomy struct {
	memory.NoEconomy
	spends []memory.SpendIntent
}

func (e *recordingEconomy) SpendMemory(_ context.Context, _ platform.UserScope, intent memory.SpendIntent) error {
	e.spends = append(e.spends, intent)
	return nil
}

// TestViewDiaryReadsBodyAndChangesNothingElseEndToEnd pins DIARY-29 against the database: the paid
// read returns the body verbatim, writes one body-free receipt targeting the diary, and leaves the
// universe clock, the revision, every episodic memory and the provenance untouched; a replay re-reads
// the body with no second spend or receipt; a released or another user's diary is not found.
func TestViewDiaryReadsBodyAndChangesNothingElseEndToEnd(t *testing.T) {
	pool := openMemoryTestPool(t)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	base := "test-view-diary-" + time.Now().Format("150405.000000000")
	userID := base + "-user"
	otherID := base + "-other"
	cleanupMemoryTestRows(t, pool, userID)
	cleanupMemoryTestRows(t, pool, otherID)
	scope, err := platform.NewUserScope(userID)
	if err != nil {
		t.Fatalf("NewUserScope failed: %v", err)
	}
	other, err := platform.NewUserScope(otherID)
	if err != nil {
		t.Fatalf("NewUserScope other failed: %v", err)
	}
	day := time.Date(2026, 6, 20, 0, 0, 0, 0, time.UTC)
	raw := NewStore(pool.PgxPool())
	seedRecallGraph(t, ctx, raw, scope, base, day)
	if _, err := raw.InsertDiary(ctx, other, memory.Diary{ID: base + "-foreign", Body: "not yours", DiaryDate: day, CreatedAt: day}); err != nil {
		t.Fatalf("InsertDiary foreign failed: %v", err)
	}
	economy := &recordingEconomy{}
	store := withEconomy(raw, economy)
	service := newGraphServices(t, graphServiceDeps{store: store, now: recallServiceDay})
	diaryID := base + "-diary"

	type snapshot struct {
		clock       string
		revision    int64
		memories    string
		provenance  int
		receipts    int
		diaryTarget int
	}
	take := func() snapshot {
		t.Helper()
		var s snapshot
		clock, err := raw.UniverseClock(ctx, scope)
		if err != nil {
			t.Fatalf("UniverseClock failed: %v", err)
		}
		if clock != nil {
			s.clock = clock.String()
		}
		if s.revision, err = raw.GetUniverseRevision(ctx, scope); err != nil {
			t.Fatalf("GetUniverseRevision failed: %v", err)
		}
		if err := pool.PgxPool().QueryRow(ctx, `
			SELECT coalesce(string_agg(row_to_json(em)::text, '|' ORDER BY em.id), '')
			FROM episodic_memories AS em WHERE em.user_id = $1`, userID).Scan(&s.memories); err != nil {
			t.Fatalf("read memories failed: %v", err)
		}
		if err := pool.PgxPool().QueryRow(ctx, `SELECT count(*) FROM memory_provenance WHERE user_id = $1`, userID).Scan(&s.provenance); err != nil {
			t.Fatalf("read provenance failed: %v", err)
		}
		if err := pool.PgxPool().QueryRow(ctx, `
			SELECT count(*), count(*) FILTER (WHERE diary_id = $2 AND episodic_memory_id IS NULL)
			FROM memory_paid_action_receipts WHERE user_id = $1`, userID, diaryID).Scan(&s.receipts, &s.diaryTarget); err != nil {
			t.Fatalf("read receipts failed: %v", err)
		}
		return s
	}
	before := take()

	first, err := service.ViewDiary(ctx, scope, base+"-op", diaryID)
	if err != nil || first.Body != "morning market run with mina" {
		t.Fatalf("first ViewDiary = %+v, %v", first, err)
	}
	after := take()
	if after.clock != before.clock || after.revision != before.revision || after.memories != before.memories || after.provenance != before.provenance {
		t.Fatalf("a diary read changed the graph: before %+v after %+v", before, after)
	}
	if after.receipts != before.receipts+1 || after.diaryTarget != 1 || len(economy.spends) != 1 || economy.spends[0] != memory.ViewDiarySpendIntent(base+"-op", diaryID) {
		t.Fatalf("first read wrote receipts %d→%d (diary target %d), spends %+v", before.receipts, after.receipts, after.diaryTarget, economy.spends)
	}
	var kind, response string
	if err := pool.PgxPool().QueryRow(ctx, `
		SELECT action_kind, response::text FROM memory_paid_action_receipts
		WHERE user_id = $1 AND operation_id = $2`, userID, base+"-op").Scan(&kind, &response); err != nil {
		t.Fatalf("read receipt failed: %v", err)
	}
	if kind != "view_diary" || response != `{"kind": "view_diary", "result": {}, "version": 1}` {
		t.Fatalf("receipt kind=%s response=%s, want a body-free view_diary envelope", kind, response)
	}

	replay, err := service.ViewDiary(ctx, scope, base+"-op", diaryID)
	if err != nil || replay != first {
		t.Fatalf("replay = %+v, %v", replay, err)
	}
	if again := take(); again != after || len(economy.spends) != 1 {
		t.Fatalf("replay changed state: %+v → %+v, spends %d", after, again, len(economy.spends))
	}
	if _, err := service.ViewDiary(ctx, scope, base+"-op", base+"-foreign"); !errors.Is(err, memory.ErrOperationConflict) {
		t.Fatalf("same id for another diary = %v, want ErrOperationConflict", err)
	}
	if _, err := service.ViewDiary(ctx, scope, base+"-foreign-op", base+"-foreign"); !errors.Is(err, memory.ErrViewDiaryNotFound) {
		t.Fatalf("another user's diary = %v, want ErrViewDiaryNotFound", err)
	}

	if _, err := pool.PgxPool().Exec(ctx, `
		INSERT INTO release_groups (id, user_id, diary_id, deleted_at) VALUES ($1, $2, $3, now())`,
		base+"-release", userID, diaryID); err != nil {
		t.Fatalf("seed release failed: %v", err)
	}
	if _, err := service.ViewDiary(ctx, scope, base+"-op", diaryID); !errors.Is(err, memory.ErrViewDiaryNotFound) {
		t.Fatalf("replay after release = %v, want ErrViewDiaryNotFound", err)
	}
	if _, err := service.ViewDiary(ctx, scope, base+"-released-op", diaryID); !errors.Is(err, memory.ErrViewDiaryNotFound) {
		t.Fatalf("first read of a released diary = %v, want ErrViewDiaryNotFound", err)
	}
	if final := take(); final.receipts != after.receipts || len(economy.spends) != 1 {
		t.Fatalf("refusals charged: receipts %d→%d spends %d", after.receipts, final.receipts, len(economy.spends))
	}
}
