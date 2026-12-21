// Package rpc is the memory context's transport adapter: thin Connect handlers
// that map proto DTOs to domain inputs and call the use-cases (ARCHITECTURE
// §2.7/§2.9#7). No policy lives here.
package rpc

import (
	"context"
	"errors"
	"time"

	"connectrpc.com/connect"
	memoryv1 "github.com/cosimosi/api/internal/gen/cosimosi/memory/v1"
	"github.com/cosimosi/api/internal/memory"
	"github.com/cosimosi/api/internal/platform"
	"github.com/cosimosi/api/internal/platform/apperr"
)

var ErrServiceRequired = errors.New("memory rpc server requires every memory service")

// The handler groups' use cases; tests bind stubs in their place.
type EncodingUseCases interface {
	Encode(ctx context.Context, scope platform.UserScope, body string, diaryDate time.Time) (memory.ExtractResult, error)
	ReviseSplit(ctx context.Context, scope platform.UserScope, body string, previous memory.ExtractResult, instruction string) (memory.ExtractResult, error)
}

type LaunchUseCases interface {
	PersistEncoded(ctx context.Context, scope platform.UserScope, body string, diaryDate time.Time, confirmed []memory.ExtractedMemory) (memory.LaunchResult, error)
}

type ReleaseUseCases interface {
	Release(ctx context.Context, scope platform.UserScope, diaryID string) (memory.ReleaseResult, error)
	Restore(ctx context.Context, scope platform.UserScope, diaryID string) (memory.RestoreResult, error)
	ListReleases(ctx context.Context, scope platform.UserScope) ([]memory.ReleaseSummary, error)
	SuggestLetGo(ctx context.Context, scope platform.UserScope, memoryID string, words string) (memory.SuggestLetGoResult, error)
	LetGo(ctx context.Context, scope platform.UserScope, memoryID string, approvedNeuronIDs []string) (memory.LetGoResult, error)
}

type ReadUseCases interface {
	Universe(ctx context.Context, scope platform.UserScope) (memory.UniverseFacts, *time.Time, error)
	UniverseRevision(ctx context.Context, scope platform.UserScope) (int64, error)
	SyncStatus(ctx context.Context, scope platform.UserScope) (memory.SyncStatus, error)
	GetProvenance(ctx context.Context, scope platform.UserScope, memoryID string) ([]memory.ProvenanceEntry, error)
	GetDiaries(ctx context.Context, scope platform.UserScope, query memory.DiaryQuery) (memory.DiaryPage, error)
	GetDiaryCalendar(ctx context.Context, scope platform.UserScope, query memory.DiaryCalendarQuery) (memory.DiaryCalendarPage, error)
}

// Services are the memory capabilities the handlers forward to, one per use-case group.
type Services struct {
	Encoding EncodingUseCases
	Launches LaunchUseCases
	Paid     PaidUseCases
	Releases ReleaseUseCases
	Reads    ReadUseCases
	Exports  ExportUseCase
}

type Server struct {
	encoding EncodingUseCases
	launches LaunchUseCases
	releases ReleaseUseCases
	reads    ReadUseCases
	*ExportServer
	*PaidServer
}

func NewServer(services Services) (*Server, error) {
	if services.Encoding == nil || services.Launches == nil || services.Releases == nil || services.Reads == nil {
		return nil, ErrServiceRequired
	}
	read, err := NewExportServer(services.Exports)
	if err != nil {
		return nil, err
	}
	paid, err := NewPaidServer(services.Paid)
	if err != nil {
		return nil, err
	}
	return &Server{
		encoding:     services.Encoding,
		launches:     services.Launches,
		releases:     services.Releases,
		reads:        services.Reads,
		ExportServer: read,
		PaidServer:   paid,
	}, nil
}

func (s *Server) SplitDiary(ctx context.Context, req *connect.Request[memoryv1.SplitDiaryRequest]) (*connect.Response[memoryv1.SplitDiaryResponse], error) {
	scope, err := platform.RequireUserScope(ctx)
	if err != nil {
		return nil, err
	}
	diaryDate, err := parseDiaryDate(req.Msg.GetDiaryDate())
	if err != nil {
		return nil, err
	}
	result, err := s.encoding.Encode(ctx, scope, req.Msg.GetBody(), diaryDate)
	if err != nil {
		return nil, domainError(err)
	}
	return connect.NewResponse(splitResponse(result)), nil
}

func (s *Server) ReviseSplit(ctx context.Context, req *connect.Request[memoryv1.ReviseSplitRequest]) (*connect.Response[memoryv1.SplitDiaryResponse], error) {
	scope, err := platform.RequireUserScope(ctx)
	if err != nil {
		return nil, err
	}
	previous := memory.ExtractResult{Memories: domainMemories(req.Msg.GetPrevious().GetMemories())}
	result, err := s.encoding.ReviseSplit(ctx, scope, req.Msg.GetBody(), previous, req.Msg.GetInstruction())
	if err != nil {
		return nil, domainError(err)
	}
	return connect.NewResponse(splitResponse(result)), nil
}

func (s *Server) LaunchStars(ctx context.Context, req *connect.Request[memoryv1.LaunchStarsRequest]) (*connect.Response[memoryv1.LaunchStarsResponse], error) {
	scope, err := platform.RequireUserScope(ctx)
	if err != nil {
		return nil, err
	}
	diaryDate, err := parseDiaryDate(req.Msg.GetDiaryDate())
	if err != nil {
		return nil, err
	}
	confirmed := domainMemories(req.Msg.GetMemories())
	result, err := s.launches.PersistEncoded(ctx, scope, req.Msg.GetBody(), diaryDate, confirmed)
	if err != nil {
		return nil, domainError(err)
	}
	return connect.NewResponse(&memoryv1.LaunchStarsResponse{
		DiaryId:              result.DiaryID,
		MemoryIds:            result.MemoryIDs,
		NewNeuronIds:         result.NewNeuronIDs,
		PastDated:            result.PastDated,
		PreviousUniverseTime: dateValue(result.PreviousUniverseTime),
		UniverseTime:         dateValue(result.UniverseTime),
	}), nil
}

func (s *Server) GetUniverse(ctx context.Context, _ *connect.Request[memoryv1.GetUniverseRequest]) (*connect.Response[memoryv1.GetUniverseResponse], error) {
	scope, err := platform.RequireUserScope(ctx)
	if err != nil {
		return nil, err
	}
	facts, universeTime, err := s.reads.Universe(ctx, scope)
	if err != nil {
		return nil, domainError(err)
	}
	return connect.NewResponse(universeResponse(facts, universeTime)), nil
}

func (s *Server) GetUniverseRevision(ctx context.Context, _ *connect.Request[memoryv1.GetUniverseRevisionRequest]) (*connect.Response[memoryv1.GetUniverseRevisionResponse], error) {
	scope, err := platform.RequireUserScope(ctx)
	if err != nil {
		return nil, err
	}
	revision, err := s.reads.UniverseRevision(ctx, scope)
	if err != nil {
		return nil, domainError(err)
	}
	return connect.NewResponse(&memoryv1.GetUniverseRevisionResponse{UniverseRevision: revision}), nil
}

func (s *Server) SyncStatus(ctx context.Context, _ *connect.Request[memoryv1.SyncStatusRequest]) (*connect.Response[memoryv1.SyncStatusResponse], error) {
	scope, err := platform.RequireUserScope(ctx)
	if err != nil {
		return nil, err
	}
	status, err := s.reads.SyncStatus(ctx, scope)
	if err != nil {
		return nil, domainError(err)
	}
	return connect.NewResponse(&memoryv1.SyncStatusResponse{
		Today:     status.Today.Format(time.DateOnly),
		NeedsSync: status.NeedsSync,
	}), nil
}

func (s *Server) GetProvenance(ctx context.Context, req *connect.Request[memoryv1.GetProvenanceRequest]) (*connect.Response[memoryv1.GetProvenanceResponse], error) {
	scope, err := platform.RequireUserScope(ctx)
	if err != nil {
		return nil, err
	}
	entries, err := s.reads.GetProvenance(ctx, scope, req.Msg.GetEpisodicMemoryId())
	if err != nil {
		return nil, domainError(err)
	}
	return connect.NewResponse(&memoryv1.GetProvenanceResponse{Entries: provenanceEntries(entries)}), nil
}

func (s *Server) GetDiaries(ctx context.Context, req *connect.Request[memoryv1.GetDiariesRequest]) (*connect.Response[memoryv1.GetDiariesResponse], error) {
	scope, err := platform.RequireUserScope(ctx)
	if err != nil {
		return nil, err
	}
	from, err := parseOptionalDiaryDate(req.Msg.GetFrom())
	if err != nil {
		return nil, domainError(err)
	}
	to, err := parseOptionalDiaryDate(req.Msg.GetTo())
	if err != nil {
		return nil, domainError(err)
	}
	sort, err := domainDiarySort(req.Msg.GetSort())
	if err != nil {
		return nil, domainError(err)
	}
	moods := make([]memory.Mood, len(req.Msg.GetMoods()))
	for i, mood := range req.Msg.GetMoods() {
		moods[i] = memory.Mood(mood)
	}
	page, err := s.reads.GetDiaries(ctx, scope, memory.DiaryQuery{
		Filter: memory.DiaryFilter{
			Keyword:     req.Msg.GetQuery(),
			Moods:       moods,
			From:        from,
			To:          to,
			MinMemories: optionalInt(req.Msg.MinMemories),
			MaxMemories: optionalInt(req.Msg.MaxMemories),
		},
		Sort:      sort,
		PageSize:  int(req.Msg.GetPageSize()),
		PageToken: req.Msg.GetPageToken(),
	})
	if err != nil {
		return nil, domainError(err)
	}
	return connect.NewResponse(diariesResponse(page)), nil
}

func (s *Server) GetDiaryCalendar(ctx context.Context, req *connect.Request[memoryv1.GetDiaryCalendarRequest]) (*connect.Response[memoryv1.GetDiaryCalendarResponse], error) {
	scope, err := platform.RequireUserScope(ctx)
	if err != nil {
		return nil, err
	}
	from, err := parseRequiredDiaryDate(req.Msg.GetFrom())
	if err != nil {
		return nil, domainError(err)
	}
	to, err := parseRequiredDiaryDate(req.Msg.GetTo())
	if err != nil {
		return nil, domainError(err)
	}
	page, err := s.reads.GetDiaryCalendar(ctx, scope, memory.DiaryCalendarQuery{
		From:      from,
		To:        to,
		PageToken: req.Msg.GetPageToken(),
	})
	if err != nil {
		return nil, domainError(err)
	}
	return connect.NewResponse(diaryCalendarResponse(page)), nil
}

func (s *Server) Release(ctx context.Context, req *connect.Request[memoryv1.ReleaseRequest]) (*connect.Response[memoryv1.ReleaseResponse], error) {
	scope, err := platform.RequireUserScope(ctx)
	if err != nil {
		return nil, err
	}
	result, err := s.releases.Release(ctx, scope, req.Msg.GetDiaryId())
	if err != nil {
		return nil, domainError(err)
	}
	return connect.NewResponse(&memoryv1.ReleaseResponse{
		DiaryId:           result.DiaryID,
		EpisodicMemoryIds: result.EpisodicMemoryIDs,
		DeletedAt:         result.DeletedAt.UTC().Format(time.RFC3339),
	}), nil
}

func (s *Server) Restore(ctx context.Context, req *connect.Request[memoryv1.RestoreRequest]) (*connect.Response[memoryv1.RestoreResponse], error) {
	scope, err := platform.RequireUserScope(ctx)
	if err != nil {
		return nil, err
	}
	result, err := s.releases.Restore(ctx, scope, req.Msg.GetDiaryId())
	if err != nil {
		return nil, domainError(err)
	}
	return connect.NewResponse(&memoryv1.RestoreResponse{
		DiaryId:           result.DiaryID,
		EpisodicMemoryIds: result.EpisodicMemoryIDs,
	}), nil
}

func (s *Server) ListReleases(ctx context.Context, _ *connect.Request[memoryv1.ListReleasesRequest]) (*connect.Response[memoryv1.ListReleasesResponse], error) {
	scope, err := platform.RequireUserScope(ctx)
	if err != nil {
		return nil, err
	}
	releases, err := s.releases.ListReleases(ctx, scope)
	if err != nil {
		return nil, domainError(err)
	}
	out := make([]*memoryv1.ReleaseSummary, 0, len(releases))
	for _, release := range releases {
		out = append(out, &memoryv1.ReleaseSummary{
			DiaryId:         release.DiaryID,
			MemoryCount:     int32(release.MemoryCount),
			RestoreDeadline: release.RestoreDeadline().UTC().Format(time.RFC3339),
		})
	}
	return connect.NewResponse(&memoryv1.ListReleasesResponse{Releases: out}), nil
}

func (s *Server) SuggestLetGo(ctx context.Context, req *connect.Request[memoryv1.SuggestLetGoRequest]) (*connect.Response[memoryv1.SuggestLetGoResponse], error) {
	scope, err := platform.RequireUserScope(ctx)
	if err != nil {
		return nil, err
	}
	result, err := s.releases.SuggestLetGo(ctx, scope, req.Msg.GetEpisodicMemoryId(), req.Msg.GetWords())
	if err != nil {
		return nil, domainError(err)
	}
	return connect.NewResponse(&memoryv1.SuggestLetGoResponse{
		Candidates: sealCandidates(result.Candidates),
		HeavyState: &memoryv1.HeavyState{Detected: result.HeavyState.Detected, Severity: result.HeavyState.Severity},
	}), nil
}

func (s *Server) LetGo(ctx context.Context, req *connect.Request[memoryv1.LetGoRequest]) (*connect.Response[memoryv1.LetGoResponse], error) {
	scope, err := platform.RequireUserScope(ctx)
	if err != nil {
		return nil, err
	}
	result, err := s.releases.LetGo(ctx, scope, req.Msg.GetEpisodicMemoryId(), req.Msg.GetApprovedNeuronIds())
	if err != nil {
		return nil, domainError(err)
	}
	return connect.NewResponse(&memoryv1.LetGoResponse{SealedNeuronIds: result.SealedNeuronIDs}), nil
}

func sealCandidates(candidates []memory.SealCandidate) []*memoryv1.SealCandidate {
	out := make([]*memoryv1.SealCandidate, 0, len(candidates))
	for _, candidate := range candidates {
		out = append(out, &memoryv1.SealCandidate{
			NeuronId: candidate.NeuronID,
			Name:     candidate.Name,
			Reason:   candidate.Reason,
		})
	}
	return out
}

func userScope(ctx context.Context) (platform.UserScope, error) {
	scope, err := platform.UserScopeFromContext(ctx)
	if err != nil {
		return platform.UserScope{}, apperr.Domain(connect.CodeUnauthenticated, apperr.ReasonPlatformUnauthenticated, err, nil)
	}
	return scope, nil
}

func parseDiaryDate(raw string) (time.Time, error) {
	diaryDate, err := time.Parse(time.DateOnly, raw)
	if err != nil {
		return time.Time{}, apperr.Domain(connect.CodeInvalidArgument, reasonDiaryDateInvalid, err, nil)
	}
	return diaryDate, nil
}

func parseOptionalDiaryDate(raw string) (*time.Time, error) {
	if raw == "" {
		return nil, nil
	}
	value, err := time.Parse(time.DateOnly, raw)
	if err != nil {
		return nil, memory.ErrDiaryDateRangeInvalid
	}
	return &value, nil
}

// A present-or-absent wire bound carried inward as a pointer. The wire field is `optional` precisely
// so 0 can be a bound the reader asked for — diaries every memory of which was let go — rather than
// the absence of a bound.
func optionalInt(raw *int32) *int {
	if raw == nil {
		return nil
	}
	value := int(*raw)
	return &value
}

func parseRequiredDiaryDate(raw string) (time.Time, error) {
	if raw == "" {
		return time.Time{}, memory.ErrDiaryDateRangeInvalid
	}
	value, err := time.Parse(time.DateOnly, raw)
	if err != nil {
		return time.Time{}, memory.ErrDiaryDateRangeInvalid
	}
	return value, nil
}

// domainError maps the use-case's canonical errors onto Connect codes.
func domainError(err error) error {
	switch {
	case errors.Is(err, memory.ErrEncodeInputRequired):
		return apperr.Domain(connect.CodeInvalidArgument, reasonEncodeInputRequired, err, nil)
	case errors.Is(err, memory.ErrEncodeBodyTooLong):
		// Invalid argument, not resource-exhausted: the diary is too long to be split into
		// passages that quote it, and only the writer can shorten it — no retry helps.
		return apperr.Domain(connect.CodeInvalidArgument, reasonEncodeBodyTooLong, err, nil)
	case errors.Is(err, memory.ErrLaunchInvalidMemories):
		return apperr.Domain(connect.CodeInvalidArgument, reasonLaunchInvalidMemories, err, nil)
	case errors.Is(err, memory.ErrRecallInputRequired):
		return apperr.Domain(connect.CodeInvalidArgument, reasonRecallInputRequired, err, nil)
	case errors.Is(err, memory.ErrViewSemanticInputRequired):
		return apperr.Domain(connect.CodeInvalidArgument, reasonViewSemanticInputRequired, err, nil)
	case errors.Is(err, memory.ErrProvenanceInputRequired):
		return apperr.Domain(connect.CodeInvalidArgument, reasonProvenanceInputRequired, err, nil)
	case errors.Is(err, memory.ErrExportFormatRequired):
		return apperr.Domain(connect.CodeInvalidArgument, reasonExportFormatRequired, err, nil)
	case errors.Is(err, memory.ErrDiaryPageTokenInvalid):
		return apperr.Domain(connect.CodeInvalidArgument, reasonDiaryPageTokenInvalid, err, nil)
	case errors.Is(err, memory.ErrDiarySearchQueryTooShort):
		return apperr.Domain(connect.CodeInvalidArgument, reasonDiarySearchQueryTooShort, err, nil)
	case errors.Is(err, memory.ErrDiaryMoodFilterInvalid):
		return apperr.Domain(connect.CodeInvalidArgument, reasonDiaryMoodFilterInvalid, err, nil)
	case errors.Is(err, memory.ErrDiaryDateRangeInvalid):
		return apperr.Domain(connect.CodeInvalidArgument, reasonDiaryDateRangeInvalid, err, nil)
	case errors.Is(err, memory.ErrDiarySortInvalid):
		return apperr.Domain(connect.CodeInvalidArgument, reasonDiarySortInvalid, err, nil)
	case errors.Is(err, memory.ErrDiaryCountRangeInvalid):
		return apperr.Domain(connect.CodeInvalidArgument, reasonDiaryCountRangeInvalid, err, nil)
	case errors.Is(err, memory.ErrReleaseInputRequired):
		return apperr.Domain(connect.CodeInvalidArgument, reasonReleaseInputRequired, err, nil)
	case errors.Is(err, memory.ErrLetGoInvalidApproved):
		return apperr.Domain(connect.CodeInvalidArgument, reasonLetGoInvalidApproved, err, nil)
	case errors.Is(err, memory.ErrOperationIDRequired):
		return apperr.Domain(connect.CodeInvalidArgument, reasonOperationIDRequired, err, nil)
	case errors.Is(err, memory.ErrOperationConflict):
		// Same client operation id, different canonical input: replaying the receipt
		// would return the wrong result, so the client must mint a fresh id.
		return apperr.Domain(connect.CodeAlreadyExists, reasonOperationConflict, err, nil)
	case errors.Is(err, memory.ErrRecallMemoryNotFound):
		return apperr.Domain(connect.CodeNotFound, reasonRecallMemoryNotFound, err, nil)
	case errors.Is(err, memory.ErrRecallNoLiveMemories):
		return apperr.Domain(connect.CodeNotFound, reasonRecallNoLiveMemories, err, nil)
	case errors.Is(err, memory.ErrViewSemanticMemoryNotFound):
		return apperr.Domain(connect.CodeNotFound, reasonViewSemanticMemoryNotFound, err, nil)
	case errors.Is(err, memory.ErrViewDiaryNotFound):
		return apperr.Domain(connect.CodeNotFound, reasonViewDiaryNotFound, err, nil)
	case errors.Is(err, memory.ErrProvenanceMemoryNotFound):
		return apperr.Domain(connect.CodeNotFound, reasonProvenanceMemoryNotFound, err, nil)
	case errors.Is(err, memory.ErrReleaseMemoryNotFound):
		return apperr.Domain(connect.CodeNotFound, reasonReleaseMemoryNotFound, err, nil)
	case errors.Is(err, memory.ErrReleaseNoLiveMemories):
		return apperr.Domain(connect.CodeNotFound, reasonReleaseNoLiveMemories, err, nil)
	case errors.Is(err, memory.ErrRestoreNotReleased):
		return apperr.Domain(connect.CodeNotFound, reasonRestoreNotReleased, err, nil)
	case errors.Is(err, memory.ErrRecallSourceChanged):
		return apperr.Domain(connect.CodeFailedPrecondition, reasonRecallSourceChanged, err, nil)
	case errors.Is(err, memory.ErrRecallMemoryUnavailable):
		return apperr.Domain(connect.CodeFailedPrecondition, reasonRecallMemoryUnavailable, err, nil)
	case errors.Is(err, memory.ErrViewSemanticStageNotRisen):
		return apperr.Domain(connect.CodeFailedPrecondition, reasonViewSemanticStageNotRisen, err, nil)
	case errors.Is(err, memory.ErrReleaseMemoryUnavailable):
		return apperr.Domain(connect.CodeFailedPrecondition, reasonReleaseMemoryUnavailable, err, nil)
	case errors.Is(err, memory.ErrAlreadyReleased):
		return apperr.Domain(connect.CodeFailedPrecondition, reasonAlreadyReleased, err, nil)
	case errors.Is(err, memory.ErrRestoreWindowExpired):
		return apperr.Domain(connect.CodeFailedPrecondition, reasonRestoreWindowExpired, err, nil)
	case errors.Is(err, memory.ErrSyncConsentRequired):
		// Consent-required is a pre-spend precondition failure: nothing was charged, so
		// the client can show the consent modal and retry under a fresh operation id.
		return apperr.Domain(connect.CodeFailedPrecondition, reasonSyncConsentRequired, err, nil)
	case errors.Is(err, memory.ErrInsufficientTwinkle):
		return apperr.Domain(connect.CodeResourceExhausted, reasonInsufficientTwinkle, err, nil)
	case errors.Is(err, memory.ErrEncodeRetryExhausted):
		// Unavailable, not ResourceExhausted: nothing was spent and no allowance was reached — the
		// extractor could not meet the extraction rules on this diary, and a fresh sample may. The
		// give-up carries WHICH invariant defeated it, and only that: the re-prompt instruction
		// quotes the writer's passage and the proposed name, which never leave the process.
		//
		// It is also the one domain refusal this context asks to be reported: a model that keeps
		// missing an invariant is an operator problem the writer cannot solve, and no other
		// telemetry watches for it.
		var exhausted *memory.EncodeRetryExhausted
		if errors.As(err, &exhausted) {
			return apperr.Reported(apperr.Domain(connect.CodeUnavailable, reasonEncodeRetryExhausted, err, exhausted.Detail()))
		}
		return apperr.Reported(apperr.Domain(connect.CodeUnavailable, reasonEncodeRetryExhausted, err, nil))
	case errors.Is(err, memory.ErrAiCallCapReached):
		// The one genuine allowance refusal on an AI path — today's per-user call cap. The window is
		// UTC, so the copy may not promise a local reset time.
		return apperr.Domain(connect.CodeResourceExhausted, reasonAiCallCapReached, err, nil)
	case errors.Is(err, memory.ErrEncodeInvalidSplit):
		// An extractor adapter emitting an out-of-schema shape is a server-side
		// contract breach, not a client mistake.
		return apperr.Internal(err)

	case errors.Is(err, memory.ErrScopeRequired):
		return apperr.Domain(connect.CodeUnauthenticated, reasonScopeRequired, err, nil)
	default:
		return apperr.Internal(err)
	}
}

// memoryDto abstracts ProposedMemory/ConfirmedMemory — one wire shape, one
// mapping: the preview and the launch must never map the same fields differently.
type memoryDto interface {
	GetName() string
	GetMood() string
	GetSourceText() string
	GetNeurons() []*memoryv1.ProposedNeuron
}

func domainMemories[T memoryDto](items []T) []memory.ExtractedMemory {
	memories := make([]memory.ExtractedMemory, 0, len(items))
	for _, item := range items {
		memories = append(memories, memory.ExtractedMemory{
			Name:       item.GetName(),
			Mood:       memory.Mood(item.GetMood()),
			SourceText: item.GetSourceText(),
			Neurons:    domainNeurons(item.GetNeurons()),
		})
	}
	return memories
}

func domainNeurons(proposed []*memoryv1.ProposedNeuron) []memory.ExtractedNeuron {
	neurons := make([]memory.ExtractedNeuron, 0, len(proposed))
	for _, item := range proposed {
		neurons = append(neurons, memory.ExtractedNeuron{
			Name: item.GetName(),
			Type: memory.NeuronType(item.GetType()),
		})
	}
	return neurons
}

// provenanceEntries maps the domain variant history onto the wire DTOs: kind/source carried as their
// bare enum strings (as the FE narrows them), universe_time as an ISO DATE. Baseline-first ordering is
// the use-case's, preserved here.
func provenanceEntries(entries []memory.ProvenanceEntry) []*memoryv1.ProvenanceEntry {
	out := make([]*memoryv1.ProvenanceEntry, 0, len(entries))
	for _, entry := range entries {
		out = append(out, &memoryv1.ProvenanceEntry{
			Kind:         string(entry.Kind),
			Source:       string(entry.Source),
			Text:         entry.Text,
			UniverseTime: entry.UniverseTime.Format(time.DateOnly),
		})
	}
	return out
}

// diariesResponse maps one archive page onto the wire DTOs: the verbatim body, ISO-DATE fields
// (created_universe_time empty-until-set for a memory-less diary), and the split refs (mood as its bare
// enum name, mapped to a color client-side).
func diariesResponse(page memory.DiaryPage) *memoryv1.GetDiariesResponse {
	diaries := make([]*memoryv1.DiaryDto, 0, len(page.Diaries))
	for _, diary := range page.Diaries {
		refs := make([]*memoryv1.DiarySplitRef, 0, len(diary.Memories))
		for _, ref := range diary.Memories {
			refs = append(refs, &memoryv1.DiarySplitRef{
				EpisodicMemoryId: ref.EpisodicMemoryID,
				Name:             ref.Name,
				Mood:             string(ref.Mood),
			})
		}
		diaries = append(diaries, &memoryv1.DiaryDto{
			Id:                  diary.ID,
			Body:                diary.Body,
			DiaryDate:           diary.DiaryDate.Format(time.DateOnly),
			CreatedUniverseTime: dateValue(diary.CreatedUniverseTime),
			Memories:            refs,
		})
	}
	return &memoryv1.GetDiariesResponse{Diaries: diaries, NextPageToken: page.NextPageToken}
}

func diaryCalendarResponse(page memory.DiaryCalendarPage) *memoryv1.GetDiaryCalendarResponse {
	days := make([]*memoryv1.DiaryDayDto, 0, len(page.Days))
	for _, day := range page.Days {
		moods := make([]*memoryv1.DiaryDayMoodDto, 0, len(day.Moods))
		for _, mood := range day.Moods {
			moods = append(moods, &memoryv1.DiaryDayMoodDto{
				Mood:   string(mood.Mood),
				Weight: float32(mood.Weight),
			})
		}
		days = append(days, &memoryv1.DiaryDayDto{
			DiaryDate: day.DiaryDate.Format(time.DateOnly),
			Moods:     moods,
		})
	}
	return &memoryv1.GetDiaryCalendarResponse{Days: days, NextPageToken: page.NextPageToken}
}

func domainDiarySort(sort memoryv1.DiarySort) (memory.DiarySort, error) {
	switch sort {
	case memoryv1.DiarySort_DIARY_SORT_UNSPECIFIED, memoryv1.DiarySort_DIARY_SORT_NEWEST:
		return memory.DiarySortNewest, nil
	case memoryv1.DiarySort_DIARY_SORT_OLDEST:
		return memory.DiarySortOldest, nil
	default:
		return "", memory.ErrDiarySortInvalid
	}
}

// domainExportFormat maps the proto ExportFormat enum onto the domain format; an unspecified/unknown
// value is a client mistake (§2.9#7 — the enum↔domain map is the handler's, the read policy the
// use-case's).
func domainExportFormat(format memoryv1.ExportFormat) (memory.ExportFormat, error) {
	switch format {
	case memoryv1.ExportFormat_EXPORT_FORMAT_CSV:
		return memory.ExportFormatCSV, nil
	case memoryv1.ExportFormat_EXPORT_FORMAT_MD:
		return memory.ExportFormatMD, nil
	default:
		return "", apperr.Domain(connect.CodeInvalidArgument, reasonExportFormatRequired, memory.ErrExportFormatRequired, nil)
	}
}

func splitResponse(result memory.ExtractResult) *memoryv1.SplitDiaryResponse {
	memories := make([]*memoryv1.ProposedMemory, 0, len(result.Memories))
	for _, extracted := range result.Memories {
		neurons := make([]*memoryv1.ProposedNeuron, 0, len(extracted.Neurons))
		for _, neuron := range extracted.Neurons {
			neurons = append(neurons, &memoryv1.ProposedNeuron{
				Name: neuron.Name,
				Type: string(neuron.Type),
			})
		}
		memories = append(memories, &memoryv1.ProposedMemory{
			Name:       extracted.Name,
			Mood:       string(extracted.Mood),
			SourceText: extracted.SourceText,
			Neurons:    neurons,
		})
	}
	return &memoryv1.SplitDiaryResponse{Memories: memories}
}

func universeResponse(facts memory.UniverseFacts, universeTime *time.Time) *memoryv1.GetUniverseResponse {
	activationsByMemory := make(map[string][]*memoryv1.NeuronActivationDto, len(facts.EpisodicMemories))
	for _, activation := range facts.Activations {
		activationsByMemory[activation.EpisodicMemoryID] = append(
			activationsByMemory[activation.EpisodicMemoryID],
			&memoryv1.NeuronActivationDto{
				NeuronId: activation.NeuronID,
				Weight:   activation.Weight,
			},
		)
	}

	memories := make([]*memoryv1.EpisodicMemoryDto, 0, len(facts.EpisodicMemories))
	for _, episodicMemory := range facts.EpisodicMemories {
		memories = append(memories, &memoryv1.EpisodicMemoryDto{
			Id:      episodicMemory.ID,
			DiaryId: episodicMemory.DiaryID,
			Name:    episodicMemory.Name,
			Emotion: &memoryv1.EmotionDto{
				Mood:      string(episodicMemory.Emotion.Mood),
				Valence:   episodicMemory.Emotion.Valence,
				Arousal:   episodicMemory.Emotion.Arousal,
				Intensity: episodicMemory.Emotion.Intensity,
			},
			BaseStrength:             episodicMemory.BaseStrength,
			RecallCount:              episodicMemory.RecallCount,
			CreatedUniverseTime:      episodicMemory.CreatedUniverseTime.Format(time.DateOnly),
			LastRecalledUniverseTime: dateString(episodicMemory.LastRecalledUniverseTime),
			Seed:                     episodicMemory.Seed,
			Activations:              activationsByMemory[episodicMemory.ID],
			DecayStages:              episodicMemory.DecayStages,
			ForgettingOffsetDays:     episodicMemory.ForgettingOffsetDays,
			CurrentText:              episodicMemory.CurrentText,
			SemanticStage:            int32(episodicMemory.SemanticStage),
		})
	}

	neurons := make([]*memoryv1.NeuronDto, 0, len(facts.Neurons))
	for _, neuron := range facts.Neurons {
		neurons = append(neurons, &memoryv1.NeuronDto{
			Id:           neuron.ID,
			Name:         neuron.Name,
			NeuronType:   string(neuron.Type),
			Connectivity: neuron.Connectivity,
		})
	}

	synapses := make([]*memoryv1.SynapseDto, 0, len(facts.Synapses))
	for _, synapse := range facts.Synapses {
		synapses = append(synapses, &memoryv1.SynapseDto{
			Id:                        synapse.ID,
			NeuronAId:                 synapse.NeuronAID,
			NeuronBId:                 synapse.NeuronBID,
			Strength:                  synapse.Strength,
			CoActivationCount:         synapse.CoActivationCount,
			LastActivatedUniverseTime: synapse.LastActivatedUniverseTime.Format(time.DateOnly),
		})
	}

	response := &memoryv1.GetUniverseResponse{
		Memories:         memories,
		Neurons:          neurons,
		Synapses:         synapses,
		UniverseRevision: facts.Revision,
	}
	if universeTime != nil {
		response.UniverseTime = universeTime.Format(time.DateOnly)
	}
	return response
}

func dateString(value *time.Time) *string {
	if value == nil {
		return nil
	}
	formatted := dateValue(value)
	return &formatted
}

// dateValue is the empty-until-set wire convention for plain-string DATE
// fields (the same one GetUniverseResponse.universe_time uses).
func dateValue(value *time.Time) string {
	if value == nil {
		return ""
	}
	return value.Format(time.DateOnly)
}
