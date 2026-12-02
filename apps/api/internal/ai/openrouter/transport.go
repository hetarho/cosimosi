package openrouter

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/cosimosi/api/internal/ai"
)

const (
	// Adapter-owned endpoint (AI-16): never env, DB or console configuration.
	baseURL             = "https://openrouter.ai/api/v1"
	chatCompletionsPath = "/chat/completions"
	modelsPath          = "/models"
	// Structural transport limits bound vendor-controlled payload memory and drain enough error
	// bytes to preserve connection reuse; they are not product tuning.
	maxResponseBytes       = 4 << 20
	maxErrorBodyDrainBytes = 64 << 10
)

// transport is the one HTTP path every OpenRouter capability shares: auth, the bounded success read
// and the mapping of every failure onto the typed error set (AI-9, AI-22). It knows no request or
// response shape of any capability, so a later capability on this provider is one more caller of do,
// never a second copy of the status table.
type transport struct {
	baseURL string // the package constant in production; a field so tests can use a fake server
	apiKey  string
	http    *http.Client
}

func newTransport(cfg ai.ProviderConfig) (*transport, error) {
	key := strings.TrimSpace(cfg.APIKey)
	if key == "" {
		return nil, fmt.Errorf("openrouter: api key is required")
	}
	httpClient := cfg.HTTPClient
	if httpClient == nil {
		// Direct package callers own their context deadline. Production roots always inject a
		// client with an explicit deployment timeout.
		httpClient = http.DefaultClient
	}
	return &transport{baseURL: baseURL, apiKey: key, http: httpClient}, nil
}

// do sends one request to path and returns the 200 body read under maxResponseBytes. A nil payload
// sends no body. Caller cancellation and deadline come back as ctx.Err() unchanged; every other
// failure is a typed ai error whose cause carries status and category only.
func (t *transport) do(ctx context.Context, method string, path string, payload []byte) ([]byte, error) {
	var body io.Reader
	if payload != nil {
		body = bytes.NewReader(payload)
	}
	req, err := http.NewRequestWithContext(ctx, method, t.baseURL+path, body)
	if err != nil {
		return nil, &ai.RateLimitedError{Provider: providerName, Err: err}
	}
	req.Header.Set("Authorization", "Bearer "+t.apiKey)
	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	resp, err := t.http.Do(req)
	if err != nil {
		if ctxErr := ctx.Err(); ctxErr != nil {
			return nil, ctxErr
		}
		return nil, &ai.RateLimitedError{
			Provider: providerName,
			Err:      fmt.Errorf("openrouter transport error: %w", err),
		}
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		drainErrorBody(resp.Body)
		if ctxErr := ctx.Err(); ctxErr != nil {
			return nil, ctxErr
		}
		return nil, mapStatus(resp)
	}

	raw, err := io.ReadAll(io.LimitReader(resp.Body, maxResponseBytes+1))
	if err != nil {
		if ctxErr := ctx.Err(); ctxErr != nil {
			return nil, ctxErr
		}
		return nil, &ai.RateLimitedError{
			Provider: providerName,
			Err:      fmt.Errorf("openrouter response body read: %w", err),
		}
	}
	if len(raw) > maxResponseBytes {
		return nil, malformed(fmt.Sprintf("response exceeds %d bytes", maxResponseBytes))
	}
	return raw, nil
}

func drainErrorBody(body io.Reader) {
	// The extra byte lets an exact-threshold body reach its underlying EOF while still bounding a
	// larger vendor response. The body itself never crosses the adapter (AI-22).
	_, _ = io.Copy(io.Discard, io.LimitReader(body, maxErrorBodyDrainBytes+1))
}

// mapStatus collapses every non-200 OpenRouter response into the shared typed set (AI-22). Only the
// status crosses; the envelope's message, metadata and body never do.
func mapStatus(resp *http.Response) error {
	cause := fmt.Errorf("openrouter status %d", resp.StatusCode)
	switch {
	case resp.StatusCode == http.StatusTooManyRequests,
		resp.StatusCode == http.StatusRequestTimeout,
		resp.StatusCode >= 500:
		return &ai.RateLimitedError{
			Provider:   providerName,
			RetryAfter: retryAfter(resp),
			Err:        cause,
		}
	default:
		// 401, 403 and 402 (credits exhausted) need an operator; so does any other request the
		// provider will keep rejecting. Credit exhaustion is never the local CostLimitError.
		return &ai.AuthFailedError{Provider: providerName, Err: cause}
	}
}

// retryAfter accepts only a non-negative delta-seconds value; an HTTP-date or garbage reads as none.
func retryAfter(resp *http.Response) time.Duration {
	seconds, err := strconv.Atoi(strings.TrimSpace(resp.Header.Get("Retry-After")))
	if err != nil || seconds < 0 {
		return 0
	}
	return time.Duration(seconds) * time.Second
}

// malformed reports an unusable provider answer: the one typed error for a body the adapter cannot
// accept. The message is the adapter's own words, never vendor text (AI-9).
func malformed(message string) error {
	return &ai.MalformedStructuredOutputError{
		Provider: providerName,
		Err:      fmt.Errorf("%s", message),
	}
}
