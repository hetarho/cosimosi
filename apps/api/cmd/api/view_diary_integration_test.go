package main

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/cosimosi/api/internal/memory"
	memorypg "github.com/cosimosi/api/internal/memory/pg"
	"github.com/cosimosi/api/internal/platform/values"
	"github.com/cosimosi/api/internal/twinkle"
)

type noPredictionError struct{}

func (noPredictionError) Differs(context.Context, string, string) (bool, error) { return false, nil }

// TestViewDiarySpendsTheDiaryViewPriceOnce proves the paid original-diary read on the real ledger
// (DIARY-29, TWINK-16): one view_diary spend at the configured price, none on replay, and an
// unaffordable read leaves no ledger row, no receipt and no body.
func TestViewDiarySpendsTheDiaryViewPriceOnce(t *testing.T) {
	pool := openEconomyTestPool(t)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	userID := fmt.Sprintf("test-view-diary-%d-user", time.Now().UnixNano())
	cleanupEconomyTestRows(t, pool, userID)
	t.Cleanup(func() {
		cleanupCtx, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		for _, table := range []string{"memory_paid_action_receipts", "diaries"} {
			if _, err := pool.PgxPool().Exec(cleanupCtx, "DELETE FROM "+table+" WHERE user_id = $1", userID); err != nil {
				t.Errorf("cleanup %s failed: %v", table, err)
			}
		}
	})
	scope := economyScope(t, userID)
	diaryID := userID + "-diary"
	if _, err := pool.PgxPool().Exec(ctx, `INSERT INTO diaries (id, user_id, body, diary_date) VALUES ($1, $2, $3, '2026-06-20')`, diaryID, userID, "the original words"); err != nil {
		t.Fatalf("seed diary failed: %v", err)
	}
	twinkleService := economyTwinkleService(t, pool)
	store := mustBindMemoryTransactions(t, memorypg.NewStore(pool.PgxPool()), twinkleService, noProgress{})
	service, err := memory.NewPaidActionService(memory.PaidActionDeps{
		Recalls:         store,
		ViewSemantics:   store,
		ViewDiaries:     store,
		PredictionError: noPredictionError{},
		Progression:     memory.NewConsolidator(nil),
		UserZone:        memory.UTCUserZone{},
	})
	if err != nil {
		t.Fatalf("NewPaidActionService failed: %v", err)
	}
	ledger := func() (rows, amount int) {
		t.Helper()
		if err := pool.PgxPool().QueryRow(ctx, `
			SELECT count(*), coalesce(sum(amount), 0)::int FROM twinkle_ledger_entries
			WHERE user_id = $1 AND kind = 'spend' AND reason = $2`, userID, string(twinkle.ReasonViewDiary)).Scan(&rows, &amount); err != nil {
			t.Fatalf("read ledger failed: %v", err)
		}
		return rows, amount
	}
	receipts := func() (count int) {
		t.Helper()
		if err := pool.PgxPool().QueryRow(ctx, `SELECT count(*) FROM memory_paid_action_receipts WHERE user_id = $1`, userID).Scan(&count); err != nil {
			t.Fatalf("read receipts failed: %v", err)
		}
		return count
	}

	for attempt := range 2 {
		result, err := service.ViewDiary(ctx, scope, "op-read", diaryID)
		if err != nil || result.Body != "the original words" {
			t.Fatalf("read %d = %+v, %v", attempt, result, err)
		}
		if rows, amount := ledger(); rows != 1 || amount != values.TwinkleDiaryViewCost {
			t.Fatalf("read %d ledger = %d rows / %d, want 1 / %d", attempt, rows, amount, values.TwinkleDiaryViewCost)
		}
		if got := receipts(); got != 1 {
			t.Fatalf("read %d receipts = %d, want 1", attempt, got)
		}
	}

	// Drain the balance until a read is no longer affordable, then expect a clean refusal.
	for i := 0; ; i++ {
		_, err := service.ViewDiary(ctx, scope, fmt.Sprintf("op-drain-%d", i), diaryID)
		if errors.Is(err, memory.ErrInsufficientTwinkle) {
			break
		}
		if err != nil || i > 1000 {
			t.Fatalf("drain %d: %v", i, err)
		}
	}
	rowsBefore, _ := ledger()
	receiptsBefore := receipts()
	result, err := service.ViewDiary(ctx, scope, "op-broke", diaryID)
	if !errors.Is(err, memory.ErrInsufficientTwinkle) || result.Body != "" {
		t.Fatalf("unaffordable read = %+v, %v", result, err)
	}
	if rows, _ := ledger(); rows != rowsBefore || receipts() != receiptsBefore {
		t.Fatalf("unaffordable read wrote ledger %d→%d receipts %d→%d", rowsBefore, rows, receiptsBefore, receipts())
	}
}
