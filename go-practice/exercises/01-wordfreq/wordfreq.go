// Package wordfreq counts words in text and reports the most common ones.
package wordfreq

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
	// TODO: lower-case the text, split it into words, trim stray apostrophes
	// and count each word in a map.
	return nil
}

// Top returns the n most common words, most common first. Words with the same
// count are sorted alphabetically so the result is always the same (map
// iteration order is random in Go). If n is larger than the number of words,
// all of them are returned; if n <= 0, the result is empty.
func Top(counts map[string]int, n int) []WordCount {
	// TODO: copy the map into a slice of WordCount, sort it, and return the
	// first n.
	return nil
}
