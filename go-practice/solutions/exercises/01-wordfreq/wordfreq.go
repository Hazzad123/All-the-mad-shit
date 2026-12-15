// Package wordfreq counts words in text and reports the most common ones.
package wordfreq

import (
	"cmp"
	"slices"
	"strings"
	"unicode"
)

// WordCount is one word and how many times it appeared.
type WordCount struct {
	Word  string
	Count int
}

// Count returns how many times each word appears in text.
//
// Words are case-insensitive ("Go" and "go" are the same word) and are made of
// letters and digits. An apostrophe belongs to a word only when it sits inside
// it ("don't"); quotes around a word ('hello') are not part of it. Anything
// else (spaces, punctuation, hyphens) separates words.
//
// The returned map is never nil, so callers can add to it safely.
func Count(text string) map[string]int {
	counts := make(map[string]int)

	// FieldsFunc splits on every rune for which the function returns true.
	// We keep letters, digits and apostrophes together, then trim the
	// apostrophes that were really quote marks at the edges.
	fields := strings.FieldsFunc(strings.ToLower(text), func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsDigit(r) && r != '\''
	})
	for _, f := range fields {
		word := strings.Trim(f, "'")
		if word == "" {
			continue // the field was only apostrophes
		}
		counts[word]++ // reading a missing key gives 0, so ++ just works
	}
	return counts
}

// Top returns the n most common words, most common first. Words with the same
// count are sorted alphabetically so the result is always the same (map
// iteration order is random in Go). If n is larger than the number of words,
// all of them are returned; if n <= 0, the result is empty.
func Top(counts map[string]int, n int) []WordCount {
	if n <= 0 {
		return []WordCount{}
	}

	all := make([]WordCount, 0, len(counts))
	for w, c := range counts {
		all = append(all, WordCount{Word: w, Count: c})
	}

	slices.SortFunc(all, func(a, b WordCount) int {
		// Higher count first: compare b to a to reverse the order.
		if c := cmp.Compare(b.Count, a.Count); c != 0 {
			return c
		}
		return cmp.Compare(a.Word, b.Word)
	})

	if n > len(all) {
		n = len(all)
	}
	return all[:n]
}
