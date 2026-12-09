import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { radius, spacing, themed } from '../theme';

const SYMBOLS = [':', '(', ')', '[', ']', '{', '}', '"', "'", '=', '<', '>', '+', '-', '_'];

export function CodeEditor({
  value,
  onChange,
  language,
  minHeight = 220,
  disabled = false,
}: {
  value: string;
  onChange: (next: string) => void;
  language: string;
  minHeight?: number;
  disabled?: boolean;
}) {
  const editor = useRef<React.ComponentRef<typeof TextInput>>(null);
  const selection = useRef({ start: value.length, end: value.length });
  const [caret, setCaret] = useState<{ start: number; end: number }>();
  const lineCount = value.split('\n').length;

  function insert(symbol: string) {
    const start = Math.min(selection.current.start, value.length);
    const end = Math.min(selection.current.end, value.length);
    onChange(`${value.slice(0, start)}${symbol}${value.slice(end)}`);
    const nextPosition = start + symbol.length;
    selection.current = { start: nextPosition, end: nextPosition };
    setCaret(selection.current);
    editor.current?.focus();
  }

  function handleChange(next: string) {
    const { start, end } = selection.current;
    const enteredNewline = next === `${value.slice(0, start)}\n${value.slice(end)}`;
    if (!enteredNewline) {
      setCaret(undefined);
      onChange(next);
      return;
    }
    const prefix = value.slice(0, start);
    const line = prefix.slice(prefix.lastIndexOf('\n') + 1);
    const indent = line.match(/^[ \t]*/)?.[0] ?? '';
    const opensBlock = language.toLowerCase() === 'python' ? line.trimEnd().endsWith(':') : line.trimEnd().endsWith('{');
    insert(`\n${indent}${opensBlock ? '    ' : ''}`);
  }

  return (
    <View style={styles.wrapper}>
      <View style={styles.header}>
        <Text style={styles.headerLabel}>{language.toUpperCase()}</Text>
        <Text style={styles.headerMeta}>{lineCount} lines</Text>
      </View>
      <View style={styles.body}>
        <View style={styles.gutter}>
          {Array.from({ length: Math.max(lineCount, 6) }).map((_, index) => (
            <Text key={index} style={styles.lineNumber}>
              {index + 1}
            </Text>
          ))}
        </View>
        <TextInput
          ref={editor}
          multiline
          editable={!disabled}
          value={value}
          onChangeText={handleChange}
          selection={caret}
          onSelectionChange={(event) => {
            const next = event.nativeEvent.selection;
            if (caret && (next.start !== caret.start || next.end !== caret.end)) return;
            selection.current = next;
            if (caret) setCaret(undefined);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          textAlignVertical="top"
          style={[styles.input, { minHeight }]}
          placeholder="Write your solution here"
          placeholderTextColor="#64748B"
          accessibilityLabel="Code editor"
        />
      </View>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.symbolBar}>
        <Pressable
          disabled={disabled}
          onPress={() => insert('    ')}
          style={styles.symbol}
          accessibilityLabel="Indent"
        >
          <Text style={styles.symbolLabel}>⇥ Tab</Text>
        </Pressable>
        {SYMBOLS.map((symbol) => (
          <Pressable key={symbol} disabled={disabled} onPress={() => insert(symbol)} style={styles.symbol}>
            <Text style={styles.symbolLabel}>{symbol}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  wrapper: {
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: '#111C2E',
  },
  headerLabel: { color: '#93C5FD', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  headerMeta: { color: '#64748B', fontSize: 11, fontWeight: '600' },
  body: { flexDirection: 'row' },
  gutter: { paddingVertical: spacing.md, paddingHorizontal: spacing.sm, backgroundColor: '#0B1322', alignItems: 'flex-end' },
  lineNumber: { color: '#475569', fontFamily: 'monospace', fontSize: 13, lineHeight: 21 },
  input: {
    flex: 1,
    color: '#E2E8F0',
    fontFamily: 'monospace',
    fontSize: 14,
    lineHeight: 21,
    padding: spacing.md,
    textAlignVertical: 'top',
  },
  symbolBar: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: '#111C2E' },
  symbol: {
    minWidth: 36,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#1E293B',
    alignItems: 'center',
  },
  symbolLabel: { color: '#CBD5F5', fontFamily: 'monospace', fontSize: 13 },
  }),
);
