package memory

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/cosimosi/api/internal/platform"
)

// fakeViewDiaryStore is a standalone ViewDiaryRepo: committed receipts persist across transactions,
// staged spends and receipts commit only when fn returns nil.
type fakeViewDiaryStore struct {
	NoEconomy
	bodies        map[string]string // "user/diary" → body; a missing key is gone, released or foreign
	receipts      map[string]PaidActionReceipt
	spends        []SpendIntent
	staged        []PaidActionReceipt
	stagedSpends  []SpendIntent
	bodyReads     int
	receiptWrites int
	refuseSpend   bool
	// raceReceipt, when set, lands as a concurrent duplicate's committed receipt during the spend.
	raceReceipt *PaidActionReceipt
}

func (f *fakeViewDiaryStore) InViewDiaryTx(_ context.Context, fn func(tx ViewDiaryTx) error) error {
	f.staged, f.stagedSpends = nil, nil
	if err := fn(f); err != nil {
		return err
	}
	if f.receipts == nil {
		f.receipts = map[string]PaidActionReceipt{}
	}
	for _, receipt := range f.staged {
		f.receipts[receipt.OperationID] = receipt
	}
	f.spends = append(f.spends, f.stagedSpends...)
	return nil
}

func (f *fakeViewDiaryStore) DiaryBody(_ context.Context, scope platform.UserScope, diaryID string) (string, error) {
	f.bodyReads++
	body, ok := f.bodies[scope.UserID()+"/"+diaryID]
	if !ok {
		return "", ErrViewDiaryNotFound
	}
	return body, nil
}

func (f *fakeViewDiaryStore) SpendMemory(_ context.Context, _ platform.UserScope, intent SpendIntent) error {
	if f.refuseSpend {
		return ErrInsufficientTwinkle
	}
	f.stagedSpends = append(f.stagedSpends, intent)
	if f.raceReceipt != nil {
		if f.receipts == nil {
			f.receipts = map[string]PaidActionReceipt{}
		}
		f.receipts[f.raceReceipt.OperationID] = *f.raceReceipt
		f.raceReceipt = nil
	}
	return nil
}

func (f *fakeViewDiaryStore) GetPaidActionReceipt(_ context.Context, _ platform.UserScope, operationID string) (PaidActionReceipt, bool, error) {
	receipt, ok := f.receipts[operationID]
	return receipt, ok, nil
}

func (f *fakeViewDiaryStore) InsertPaidActionReceipt(_ context.Context, _ platform.UserScope, receipt PaidActionReceipt) error {
	f.receiptWrites++
	f.staged = append(f.staged, receipt)
	return nil
}

func newViewDiaryFixture() (*PaidActionService, *fakeViewDiaryStore, platform.UserScope) {
	store := &fakeViewDiaryStore{bodies: map[string]string{"owner/d1": "dear diary", "owner/d2": "another day"}}
	scope, err := platform.NewUserScope("owner")
	if err != nil {
		panic(err)
	}
	return &PaidActionService{viewDiaries: store}, store, scope
}

func TestViewDiaryChargesOnceAndReplaysWithoutBody(t *testing.T) {
	service, store, scope := newViewDiaryFixture()
	ctx := context.Background()
	first, err := service.ViewDiary(ctx, scope, "op-1", "d1")
	if err != nil || first.Body != "dear diary" {
		t.Fatalf("first read = %+v, %v", first, err)
	}
	if len(store.spends) != 1 || store.spends[0] != ViewDiarySpendIntent("op-1", "d1") || len(store.receipts) != 1 {
		t.Fatalf("first read spends %+v receipts %+v", store.spends, store.receipts)
	}
	receipt := store.receipts["op-1"]
	if receipt.Kind != PaidActionViewDiary || receipt.DiaryID == nil || *receipt.DiaryID != "d1" || receipt.EpisodicMemoryID != nil {
		t.Fatalf("receipt = %+v", receipt)
	}
	if string(receipt.Response) != `{"version":1,"kind":"view_diary","result":{}}` || strings.Contains(string(receipt.Response), "dear diary") {
		t.Fatalf("receipt response = %s", receipt.Response)
	}

	reads, writes := store.bodyReads, store.receiptWrites
	replay, err := service.ViewDiary(ctx, scope, "op-1", "d1")
	if err != nil || replay.Body != "dear diary" {
		t.Fatalf("replay = %+v, %v", replay, err)
	}
	if store.bodyReads != reads+1 || store.receiptWrites != writes || len(store.spends) != 1 {
		t.Fatalf("replay must re-read the body with no spend and no receipt: reads %d→%d writes %d→%d spends %d", reads, store.bodyReads, writes, store.receiptWrites, len(store.spends))
	}
	if _, err := service.ViewDiary(ctx, scope, "op-1", "d2"); !errors.Is(err, ErrOperationConflict) {
		t.Fatalf("same id for another diary = %v, want ErrOperationConflict", err)
	}

	// The diary was released after the committed read: the replay answers like a first read would.
	delete(store.bodies, "owner/d1")
	if _, err := service.ViewDiary(ctx, scope, "op-1", "d1"); !errors.Is(err, ErrViewDiaryNotFound) {
		t.Fatalf("replay after release = %v, want ErrViewDiaryNotFound", err)
	}
	if len(store.spends) != 1 || store.receiptWrites != writes {
		t.Fatalf("a released replay must not charge: spends %d writes %d", len(store.spends), store.receiptWrites)
	}
}

func TestViewDiaryRefusalsChargeNothing(t *testing.T) {
	ctx := context.Background()
	cases := []struct {
		name, operation, diary string
		want                   error
	}{
		{"blank operation", "  ", "d1", ErrOperationIDRequired},
		{"empty diary", "op", "", ErrViewDiaryNotFound},
		{"missing diary", "op", "nope", ErrViewDiaryNotFound},
		{"another user's diary", "op", "foreign", ErrViewDiaryNotFound},
	}
	for _, c := range cases {
		service, store, scope := newViewDiaryFixture()
		store.bodies["intruder/foreign"] = "not yours"
		result, err := service.ViewDiary(ctx, scope, c.operation, c.diary)
		if !errors.Is(err, c.want) || result.Body != "" || len(store.spends) != 0 || store.receiptWrites != 0 || len(store.receipts) != 0 {
			t.Fatalf("%s: %+v, %v (spends %d receipts %d)", c.name, result, err, len(store.spends), store.receiptWrites)
		}
	}
	service, _, _ := newViewDiaryFixture()
	if _, err := service.ViewDiary(ctx, platform.UserScope{}, "op", "d1"); !errors.Is(err, ErrScopeRequired) {
		t.Fatalf("no scope = %v", err)
	}
}

func TestViewDiaryUnaffordableReturnsNoBody(t *testing.T) {
	service, store, scope := newViewDiaryFixture()
	store.refuseSpend = true
	result, err := service.ViewDiary(context.Background(), scope, "op", "d1")
	if !errors.Is(err, ErrInsufficientTwinkle) || result.Body != "" || len(store.spends) != 0 || store.receiptWrites != 0 || len(store.receipts) != 0 {
		t.Fatalf("unaffordable read = %+v, %v (spends %d receipts %d)", result, err, len(store.spends), store.receiptWrites)
	}
}

// A concurrent duplicate that committed first leaves its receipt visible after the deduped spend:
// the loser returns the body and writes no second receipt.
func TestViewDiaryConcurrentDuplicateWritesNoSecondReceipt(t *testing.T) {
	service, store, scope := newViewDiaryFixture()
	response, err := encodeReceiptResponse(diaryViewReceipt{})
	if err != nil {
		t.Fatal(err)
	}
	store.raceReceipt = &PaidActionReceipt{OperationID: "op", Kind: PaidActionViewDiary, RequestFingerprint: viewDiaryFingerprint("d1"), DiaryID: stringPtr("d1"), Response: response}
	result, err := service.ViewDiary(context.Background(), scope, "op", "d1")
	if err != nil || result.Body != "dear diary" || store.receiptWrites != 0 {
		t.Fatalf("loser = %+v, %v, receipt writes %d", result, err, store.receiptWrites)
	}
}

func TestDiaryViewReceiptCodecCarriesNoBody(t *testing.T) {
	if _, err := encodeReceiptResponse(ViewDiaryResult{Body: "secret"}); !errors.Is(err, ErrReceiptFormat) {
		t.Fatalf("encoding a ViewDiaryResult = %v, want ErrReceiptFormat", err)
	}
	var out diaryViewReceipt
	if err := decodeReceiptResponse([]byte(`{"version":1,"kind":"view_diary","result":{}}`), &out); err != nil {
		t.Fatalf("decode empty result: %v", err)
	}
	for _, bad := range []string{
		`{"version":1,"kind":"view_diary","result":{"body":"secret"}}`,
		`{"version":1,"kind":"view_semantic","result":{}}`,
		`{"Body":"secret"}`,
	} {
		if err := decodeReceiptResponse([]byte(bad), &out); !errors.Is(err, ErrReceiptFormat) {
			t.Fatalf("decode %s = %v, want ErrReceiptFormat", bad, err)
		}
	}
	var semantic ViewSemanticResult
	if err := decodeReceiptResponse([]byte(`{"version":1,"kind":"view_diary","result":{}}`), &semantic); !errors.Is(err, ErrReceiptFormat) {
		t.Fatalf("a view_diary receipt must not decode as another kind: %v", err)
	}
}
