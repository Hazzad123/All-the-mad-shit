package wordfreq

import (
	"maps"
	"reflect"
	"testing"
)

func TestCount(t *testing.T) {
	tests := []struct {
		name string
		text string
		want map[string]int
		why  string
	}{
		{
			name: "empty text",
			text: "",
			want: map[string]int{},
			why:  "no words means an empty map",
		},
		{
			name: "single word",
			text: "hello",
			want: map[string]int{"hello": 1},
			why:  "one word, counted once",
		},
		{
			name: "case-insensitive",
			text: "Hello hello HELLO",
			want: map[string]int{"hello": 3},
			why:  "words are compared lower-cased, so these are the same word",
		},
		{
			name: "punctuation separates words",
			text: "Hi, there! Hi?",
			want: map[string]int{"hi": 2, "there": 1},
			why:  "commas, ! and ? are not part of a word",
		},
		{
			name: "digits are part of words",
			text: "route 66, route 66",
			want: map[string]int{"route": 2, "66": 2},
			why:  "letters and digits both make up words",
		},
		{
			name: "apostrophe inside a word",
			text: "Don't stop, don't",
			want: map[string]int{"don't": 2, "stop": 1},
			why:  "an apostrophe between letters belongs to the word",
		},
		{
			name: "quotes around a word",
			text: "'quoted' words",
			want: map[string]int{"quoted": 1, "words": 1},
			why:  "apostrophes at the start or end of a word are quote marks, not part of it",
		},
		{
			name: "hyphens split words",
			text: "well-known",
			want: map[string]int{"well": 1, "known": 1},
			why:  "a hyphen is not a letter, digit or apostrophe",
		},
		{
			name: "tabs and newlines",
			text: "one\ttwo\nthree  one",
			want: map[string]int{"one": 2, "two": 1, "three": 1},
			why:  "any whitespace separates words",
		},
		{
			name: "non-English letters",
			text: "Café café naïve",
			want: map[string]int{"café": 2, "naïve": 1},
			why:  "letters include accented letters (use unicode.IsLetter, not a-z)",
		},
		{
			name: "only punctuation",
			text: "... !!! ''' ---",
			want: map[string]int{},
			why:  "nothing here is a word, including the lone apostrophes",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := Count(tt.text)
			if got == nil {
				t.Fatalf("Count(%q) returned a nil map; return an empty map instead so callers can write to it", tt.text)
			}
			if !maps.Equal(got, tt.want) {
				t.Errorf("Count(%q)\n got: %v\nwant: %v\n why: %s", tt.text, got, tt.want, tt.why)
			}
		})
	}
}

func TestTop(t *testing.T) {
	counts := map[string]int{
		"go":     5,
		"code":   3,
		"test":   3,
		"api":    3,
		"deploy": 1,
	}

	tests := []struct {
		name string
		n    int
		want []WordCount
		why  string
	}{
		{
			name: "top 1",
			n:    1,
			want: []WordCount{{"go", 5}},
			why:  "the highest count comes first",
		},
		{
			name: "ties sorted alphabetically",
			n:    4,
			want: []WordCount{{"go", 5}, {"api", 3}, {"code", 3}, {"test", 3}},
			why:  "equal counts are ordered by word (a-z) so the output is stable",
		},
		{
			name: "n larger than number of words",
			n:    10,
			want: []WordCount{{"go", 5}, {"api", 3}, {"code", 3}, {"test", 3}, {"deploy", 1}},
			why:  "asking for more than exist returns them all, not a panic",
		},
		{
			name: "n is zero",
			n:    0,
			want: []WordCount{},
			why:  "zero words requested means an empty result",
		},
		{
			name: "n is negative",
			n:    -3,
			want: []WordCount{},
			why:  "a negative n is treated like zero (and must not panic)",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := Top(counts, tt.n)
			if len(got) != len(tt.want) || (len(got) > 0 && !reflect.DeepEqual(got, tt.want)) {
				t.Errorf("Top(counts, %d)\n got: %v\nwant: %v\n why: %s", tt.n, got, tt.want, tt.why)
			}
		})
	}

	t.Run("does not modify the input map", func(t *testing.T) {
		before := maps.Clone(counts)
		Top(counts, 2)
		if !maps.Equal(before, counts) {
			t.Errorf("Top changed its input map: got %v, want %v", counts, before)
		}
	})

	t.Run("empty map", func(t *testing.T) {
		if got := Top(map[string]int{}, 3); len(got) != 0 {
			t.Errorf("Top(empty, 3) = %v, want an empty slice", got)
		}
	})

	t.Run("works with Count", func(t *testing.T) {
		got := Top(Count("the cat and the hat and the bat"), 2)
		want := []WordCount{{"the", 3}, {"and", 2}}
		if !reflect.DeepEqual(got, want) {
			t.Errorf("Top(Count(...), 2) = %v, want %v", got, want)
		}
	})
}
