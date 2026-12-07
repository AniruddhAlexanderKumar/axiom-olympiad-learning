import { AppIcon, type AppIconName } from './AppIcon';
import React, { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { uiFont } from '../theme';
import { Mascot, type MascotMood } from './Mascot';
import { Button } from './ui';
import { lightColors as colors, radius, spacing } from '../theme';

const useNativeDriver = Platform.OS !== 'web';
const MAX = 1120;

const BLUE = '#1CB0F6';
const BLUE_DARK = '#1899D6';
const INK = '#0B2540';
const SKY = '#E6F7FF';

const goRegister = () => router.push({ pathname: '/auth', params: { mode: 'register' } });
const goLogin = () => router.push({ pathname: '/auth', params: { mode: 'login' } });

export function Landing() {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const medium = width >= 640;
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [faqY, setFaqY] = useState(0);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.white }} edges={['top', 'left', 'right']}>
      <ScrollView ref={scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
        <NavBar wide={wide} onFaq={() => scroll.current?.scrollTo({ y: faqY, animated: true })} />
        <Hero wide={wide} />
        <Stats medium={medium} />
        <HowItWorks wide={wide} />
        <LearnFeature wide={wide} />
        <CompeteFeature wide={wide} />
        <Motivation medium={medium} wide={wide} />
        <Helper wide={wide} />
        <View onLayout={(event) => setFaqY(event.nativeEvent.layout.y)}>
          <Faq />
        </View>
        <FinalCta wide={wide} />
        <Footer />
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ children, style, inner }: { children: React.ReactNode; style?: object; inner?: object }) {
  return (
    <View style={[{ width: '100%', alignItems: 'center', paddingHorizontal: spacing.lg }, style]}>
      <View style={[{ width: '100%', maxWidth: MAX }, inner]}>{children}</View>
    </View>
  );
}

export function Wordmark({ size = 26, light = false }: { size?: number; light?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Mascot mood="idle" size={size * 1.45} still />
      <Text style={{ fontSize: size, fontWeight: '900', color: light ? colors.white : BLUE, letterSpacing: -0.8 }}>zumi</Text>
    </View>
  );
}

function NavBar({ wide, onFaq }: { wide: boolean; onFaq: () => void }) {
  return (
    <Section style={{ borderBottomWidth: 1, borderBottomColor: '#EEF2F6' }} inner={styles.nav}>
      <Wordmark />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        {wide ? (
          <Pressable onPress={onFaq} accessibilityRole="link">
            <Text style={styles.navLink}>FAQ</Text>
          </Pressable>
        ) : null}
        <Button label="Sign in" variant="secondary" light small onPress={goLogin} />
        {wide ? <Button label="Get started" small onPress={goRegister} /> : null}
      </View>
    </Section>
  );
}

function Float({ children, delay = 0, distance = 6, style }: { children: React.ReactNode; delay?: number; distance?: number; style?: object }) {
  const y = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(y, { toValue: -distance, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver }),
        Animated.timing(y, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [y, delay, distance]);
  return <Animated.View style={[{ position: 'absolute', transform: [{ translateY: y }] }, style]}>{children}</Animated.View>;
}

function HeroScene({ size }: { size: number }) {
  const dino = size * 0.62;
  return (
    <View style={{ width: size, height: size * 0.92, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          position: 'absolute',
          width: size * 0.82,
          height: size * 0.82,
          borderRadius: size,
          backgroundColor: SKY,
        }}
      />
      <View style={{ position: 'absolute', width: size * 0.6, height: size * 0.6, borderRadius: size, backgroundColor: '#CDEFFF' }} />
      <Mascot mood="cheer" size={dino} />
      <Float delay={0} style={{ left: 0, top: size * 0.08 }}>
        <View style={[styles.floatCard, { transform: [{ rotate: '-4deg' }] }]}>
          <Text style={styles.codeLine}>
            <Text style={{ color: '#C084FC' }}>print</Text>
            <Text style={{ color: '#E2E8F0' }}>(</Text>
            <Text style={{ color: '#86EFAC' }}>&quot;Hello, Zumi!&quot;</Text>
            <Text style={{ color: '#E2E8F0' }}>)</Text>
          </Text>
          <Text style={[styles.codeLine, { color: '#94A3B8', marginTop: 4 }]}>→ Hello, Zumi!</Text>
        </View>
      </Float>
      <Float delay={500} style={{ right: 0, top: size * 0.16 }}>
        <View style={[styles.pill, { backgroundColor: '#FFF4D6', borderColor: '#FFD866' }]}>
          <Text style={[styles.pillText, { color: '#B26B00' }]}> <AppIcon name="flame-outline" color="#B26B00" size={14} /> 7-day streak</Text>
        </View>
      </Float>
      <Float delay={900} style={{ left: size * 0.04, bottom: size * 0.14 }}>
        <View style={[styles.pill, { backgroundColor: '#E8FBEA', borderColor: '#8EE09A' }]}>
          <Text style={[styles.pillText, { color: '#1F7A2E' }]}>All tests passed</Text>
        </View>
      </Float>
      <Float delay={1300} style={{ right: size * 0.03, bottom: size * 0.2 }}>
        <View style={[styles.pill, { backgroundColor: '#F3E5FF', borderColor: '#D3A6FF' }]}>
          <Text style={[styles.pillText, { color: '#7A3DB8' }]}><AppIcon name="star-outline" color="#7A3DB8" size={14} /> +40 XP</Text>
        </View>
      </Float>
    </View>
  );
}

function Hero({ wide }: { wide: boolean }) {
  const { width } = useWindowDimensions();
  const scene = wide ? 460 : Math.min(width - spacing.lg * 2, 380);
  const text = (
    <View style={{ flex: wide ? 1 : undefined, gap: spacing.lg, alignItems: wide ? 'flex-start' : 'center' }}>
      <View style={styles.eyebrow}>
        <Text style={styles.eyebrowText}>PYTHON · USACO · ACSL</Text>
      </View>
      <Text style={[styles.h1, { fontSize: wide ? 56 : 38, lineHeight: wide ? 62 : 44, textAlign: wide ? 'left' : 'center' }]}>
        The fun way to learn to code <Text style={{ color: BLUE }}>and win contests.</Text>
      </Text>
      <Text style={[styles.lead, { textAlign: wide ? 'left' : 'center', maxWidth: 520 }]}>
        Bite-sized Python lessons that feel like a game. When you are ready, train for USACO and ACSL with real problems,
        graded test by test.
      </Text>
      <View style={{ gap: spacing.sm, width: wide ? 340 : '100%', maxWidth: 420 }}>
        <Button label="Get started, it's free" onPress={goRegister} />
        <Button label="I already have an account" variant="secondary" light onPress={goLogin} />
      </View>
      <Text style={styles.fine}>No installs. Lessons and code run right in your browser.</Text>
    </View>
  );
  return (
    <Section style={{ paddingTop: wide ? 64 : 28, paddingBottom: wide ? 72 : 40 }}>
      {wide ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 48 }}>
          {text}
          <HeroScene size={scene} />
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: spacing.lg }}>
          <HeroScene size={scene} />
          {text}
        </View>
      )}
    </Section>
  );
}

function Stats({ medium }: { medium: boolean }) {
  const items = [
    { value: '27', label: 'bite-sized lessons' },
    { value: '8', label: 'question types' },
    { value: '11', label: 'contest problems' },
    { value: '4', label: 'coding languages' },
  ];
  return (
    <Section style={{ backgroundColor: BLUE, paddingVertical: spacing.xl }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-around', rowGap: spacing.lg }}>
        {items.map((item) => (
          <View key={item.label} style={{ alignItems: 'center', width: medium ? '25%' : '50%' }}>
            <Text style={{ fontSize: 40, fontWeight: '900', color: colors.white, letterSpacing: -1 }}>{item.value}</Text>
            <Text style={{ fontSize: 14, fontWeight: '700', color: 'rgba(255,255,255,0.88)' }}>{item.label}</Text>
          </View>
        ))}
      </View>
    </Section>
  );
}

function SectionHeading({ kicker, title, body, center = true }: { kicker: string; title: string; body?: string; center?: boolean }) {
  return (
    <View style={{ gap: spacing.sm, alignItems: center ? 'center' : 'flex-start', marginBottom: spacing.xl }}>
      <Text style={styles.kicker}>{kicker}</Text>
      <Text style={[styles.h2, { textAlign: center ? 'center' : 'left' }]}>{title}</Text>
      {body ? <Text style={[styles.lead, { textAlign: center ? 'center' : 'left', maxWidth: 640 }]}>{body}</Text> : null}
    </View>
  );
}

function HowItWorks({ wide }: { wide: boolean }) {
  const steps: { icon: AppIconName; tint: string; title: string; body: string }[] = [
    {
      icon: 'compass-outline',
      tint: '#E6F7FF',
      title: 'Find your level',
      body: 'A two-minute placement quiz drops you at the right spot. Total beginners start at print().',
    },
    {
      icon: 'locate-outline',
      tint: '#FFF4D6',
      title: 'Learn a little every day',
      body: 'Five-minute lessons with instant feedback. Keep your streak alive and watch your path fill up.',
    },
    {
      icon: 'trophy-outline',
      tint: '#F3E5FF',
      title: 'Compete for real',
      body: 'Solve USACO and ACSL style problems. Your code runs against hidden tests, just like contest day.',
    },
  ];
  return (
    <Section style={{ paddingVertical: 72 }}>
      <SectionHeading kicker="HOW IT WORKS" title="From your first print() to your first contest" />
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: spacing.lg }}>
        {steps.map((step, index) => (
          <View key={step.title} style={[styles.stepCard, wide && { flex: 1 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={[styles.stepIcon, { backgroundColor: step.tint }]}>
                <AppIcon name={step.icon} size={30} />
              </View>
              <Text style={styles.stepNumber}>0{index + 1}</Text>
            </View>
            <Text style={styles.h3}>{step.title}</Text>
            <Text style={styles.body}>{step.body}</Text>
          </View>
        ))}
      </View>
    </Section>
  );
}

function Bullet({ icon, title, body }: { icon: AppIconName; title: string; body: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
      <View style={styles.bulletIcon}>
        <AppIcon name={icon} size={20} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.h3, { fontSize: 17 }]}>{title}</Text>
        <Text style={styles.body}>{body}</Text>
      </View>
    </View>
  );
}

function FeatureRow({ wide, visual, children, flip = false }: { wide: boolean; visual: React.ReactNode; children: React.ReactNode; flip?: boolean }) {
  if (!wide) {
    return (
      <View style={{ gap: spacing.xl }}>
        <View style={{ alignItems: 'center' }}>{visual}</View>
        {children}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: flip ? 'row-reverse' : 'row', alignItems: 'center', gap: 64 }}>
      <View style={{ flex: 1, alignItems: 'center' }}>{visual}</View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

function PathPreview() {
  const nodes: { icon: AppIconName; color: string; edge: string; x: number; label: string; current?: boolean }[] = [
    { icon: 'checkmark', color: '#FFC800', edge: '#E5A500', x: 0, label: 'Printing · mastered' },
    { icon: 'checkmark', color: BLUE, edge: BLUE_DARK, x: 56, label: 'Variables' },
    { icon: 'star', color: '#58CC02', edge: '#46A302', x: 20, label: 'Conditionals', current: true },
    { icon: 'lock-closed-outline', color: '#E5E7EB', edge: '#CBD2D9', x: -48, label: 'Loops' },
    { icon: 'lock-closed-outline', color: '#E5E7EB', edge: '#CBD2D9', x: -6, label: 'Functions' },
  ];
  return (
    <View style={styles.phone}>
      <View style={[styles.miniBanner, { backgroundColor: '#58CC02', borderBottomColor: '#46A302' }]}>
        <Text style={styles.miniBannerUnit}>UNIT 3 · 1/3</Text>
        <Text style={styles.miniBannerTitle}>Conditionals</Text>
      </View>
      <View style={{ alignItems: 'center', gap: 14, paddingVertical: spacing.md }}>
        {nodes.map((node) => (
          <View key={node.label} style={{ transform: [{ translateX: node.x }], alignItems: 'center' }}>
            {node.current ? (
              <View style={styles.startBubble}>
                <Text style={{ color: '#58CC02', fontWeight: '900', fontSize: 12, letterSpacing: 1 }}>START</Text>
              </View>
            ) : null}
            <View style={[styles.miniRing, node.current && { borderColor: '#58CC02' }]}>
              <View style={[styles.miniNode, { backgroundColor: node.color, borderBottomColor: node.edge }]}>
                <AppIcon name={node.icon} size={20} color={node.icon === 'lock-closed-outline' ? '#526174' : '#fff'} />
              </View>
            </View>
          </View>
        ))}
      </View>
      <View style={{ position: 'absolute', left: 22, top: 232 }}>
        <Mascot mood="happy" size={72} />
      </View>
    </View>
  );
}

function LearnFeature({ wide }: { wide: boolean }) {
  return (
    <Section style={{ paddingVertical: 72, backgroundColor: '#F7FBFE' }}>
      <FeatureRow wide={wide} visual={<PathPreview />}>
        <SectionHeading
          center={!wide}
          kicker="LEARN"
          title="A path that meets you where you are"
          body="Nine units take you from print() to classes. Each unit has a core lesson, a practice round and a challenge that ends with real code."
        />
        <View style={{ gap: spacing.lg }}>
          <Bullet icon="extension-puzzle-outline" title="8 kinds of questions" body="Multiple choice, word banks, matching, ordering lines, find the bug and writing real programs." />
          <Bullet icon="book-outline" title="Tips for every unit" body="Key ideas, worked examples and the mistakes everyone makes, one tap away." />
          <Bullet icon="barbell-outline" title="Practice your weak spots" body="Zumi remembers what tripped you up and brings it back until it sticks. No hearts lost." />
          <Bullet icon="play-skip-forward-outline" title="Already know some Python?" body="Take a quick test to jump ahead and skip what you know." />
        </View>
      </FeatureRow>
    </Section>
  );
}

function CodeMock() {
  const kw = { color: '#C084FC' };
  const fn = { color: '#60A5FA' };
  const num = { color: '#FBBF24' };
  const plain = { color: '#E2E8F0' };
  const lines: React.ReactNode[] = [
    <Text key="1"><Text style={plain}>n </Text><Text style={kw}>=</Text><Text style={plain}> </Text><Text style={fn}>int</Text><Text style={plain}>(</Text><Text style={fn}>input</Text><Text style={plain}>())</Text></Text>,
    <Text key="2"><Text style={plain}>cows </Text><Text style={kw}>=</Text><Text style={plain}> </Text><Text style={fn}>list</Text><Text style={plain}>(</Text><Text style={fn}>map</Text><Text style={plain}>(</Text><Text style={fn}>int</Text><Text style={plain}>, </Text><Text style={fn}>input</Text><Text style={plain}>().split()))</Text></Text>,
    <Text key="3"><Text style={plain}>best </Text><Text style={kw}>=</Text><Text style={num}> 0</Text></Text>,
    <Text key="4"><Text style={kw}>for</Text><Text style={plain}> c </Text><Text style={kw}>in</Text><Text style={plain}> cows:</Text></Text>,
    <Text key="5"><Text style={plain}>    best </Text><Text style={kw}>=</Text><Text style={plain}> </Text><Text style={fn}>max</Text><Text style={plain}>(best, c)</Text></Text>,
    <Text key="6"><Text style={fn}>print</Text><Text style={plain}>(best)</Text></Text>,
  ];
  const tests = ['Test 1', 'Test 2', 'Test 3', 'Test 4'];
  return (
    <View style={styles.editor}>
      <View style={styles.editorBar}>
        <View style={[styles.dot, { backgroundColor: '#FF5F57' }]} />
        <View style={[styles.dot, { backgroundColor: '#FEBC2E' }]} />
        <View style={[styles.dot, { backgroundColor: '#28C840' }]} />
        <Text style={styles.editorTitle}>solution.py · USACO Bronze</Text>
      </View>
      <View style={{ padding: spacing.lg, gap: 6 }}>
        {lines.map((line, index) => (
          <View key={index} style={{ flexDirection: 'row', gap: spacing.md }}>
            <Text style={[styles.codeLine, { color: '#475569', width: 14, textAlign: 'right' }]}>{index + 1}</Text>
            <Text style={styles.codeLine}>{line}</Text>
          </View>
        ))}
      </View>
      <View style={styles.results}>
        {tests.map((test) => (
          <View key={test} style={styles.resultChip}>
            <AppIcon name="checkmark" size={12} color="#4ADE80" />
            <Text style={{ color: '#CBD5E1', fontWeight: '700', fontSize: 12 }}>{test}</Text>
          </View>
        ))}
      </View>
      <View style={styles.passBar}>
        <Text style={{ color: colors.white, fontWeight: '900', fontSize: 14 }}>Accepted · 4/4 tests passed</Text>
      </View>
    </View>
  );
}

function CompeteFeature({ wide }: { wide: boolean }) {
  return (
    <Section style={{ paddingVertical: 72 }}>
      <FeatureRow wide={wide} flip visual={<CodeMock />}>
        <SectionHeading
          center={!wide}
          kicker="COMPETE"
          title="Real problems. Real judges."
          body="When the basics click, step up to contest training built around USACO and ACSL."
        />
        <View style={{ gap: spacing.lg }}>
          <Bullet icon="medal-outline" title="USACO Bronze to Gold, plus ACSL" body="Topics unlock as you learn, from simulation and brute force up to graphs." />
          <Bullet icon="flask-outline" title="Graded test by test" body="Submit in Python, C++, Java or JavaScript and see exactly which tests pass." />
          <Bullet icon="timer-outline" title="Timed mock contests" body="Practise under contest conditions with a clock running." />
          <Bullet icon="flash-outline" title="Race a friend" body="Share a code, solve the same problem and see who gets it first." />
        </View>
      </FeatureRow>
    </Section>
  );
}

function Motivation({ medium, wide }: { medium: boolean; wide: boolean }) {
  const cards: { icon: AppIconName; title: string; body: string; tint: string }[] = [
    { icon: 'flame-outline', title: 'Streaks', body: 'A lesson a day keeps the streak alive.', tint: '#FFF4D6' },
    { icon: 'star-outline', title: 'XP and levels', body: 'Every right answer moves you up a level.', tint: '#E6F7FF' },
    { icon: 'medal-outline', title: 'Weekly leagues', body: 'Climb from Bronze to Diamond each week.', tint: '#F3E5FF' },
    { icon: 'ribbon-outline', title: 'Badges', body: 'Unlock badges for big milestones.', tint: '#E8FBEA' },
  ];
  return (
    <Section style={{ paddingVertical: 72, backgroundColor: '#F7FBFE' }}>
      <SectionHeading kicker="STAY MOTIVATED" title="Built to make practice a habit" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, justifyContent: 'center' }}>
        {cards.map((card) => (
          <View
            key={card.title}
            style={[styles.motiveCard, { width: wide ? '22.5%' : medium ? '47%' : '100%' }]}
          >
            <View style={[styles.stepIcon, { backgroundColor: card.tint }]}>
              <AppIcon name={card.icon} size={30} />
            </View>
            <Text style={styles.h3}>{card.title}</Text>
            <Text style={styles.body}>{card.body}</Text>
          </View>
        ))}
      </View>
    </Section>
  );
}

function Helper({ wide }: { wide: boolean }) {
  const [mood, setMood] = useState<MascotMood>('think');
  return (
    <Section style={{ paddingVertical: 72 }}>
      <View style={[styles.helper, { flexDirection: wide ? 'row' : 'column' }]}>
        <Pressable
          onPress={() => setMood((current) => (current === 'think' ? 'cheer' : current === 'cheer' ? 'happy' : 'think'))}
          accessibilityLabel="Tap Zumi"
        >
          <Mascot mood={mood} size={wide ? 180 : 150} />
        </Pressable>
        <View style={{ flex: wide ? 1 : undefined, gap: spacing.md, alignItems: wide ? 'flex-start' : 'center' }}>
          <Text style={[styles.h2, { textAlign: wide ? 'left' : 'center' }]}>Meet Zumi, your study buddy</Text>
          <Text style={[styles.lead, { textAlign: wide ? 'left' : 'center' }]}>
            Zumi the dinosaur cheers your wins, explains every answer you get wrong and nudges you back to the questions
            you missed. Go on, give Zumi a tap.
          </Text>
        </View>
      </View>
    </Section>
  );
}

const FAQS = [
  {
    q: 'Is Zumi free?',
    a: 'Yes. Every lesson, practice round, contest problem and mock contest is free to use.',
  },
  {
    q: 'Do I need to know how to code already?',
    a: 'Not at all. The Python path starts with print() and builds up one idea at a time. If you already know some Python, the placement quiz or a jump-ahead test skips the parts you know.',
  },
  {
    q: 'What are USACO and ACSL?',
    a: 'USACO, the USA Computing Olympiad, is an online programming contest with Bronze, Silver, Gold and Platinum divisions. ACSL, the American Computer Science League, runs computer science contests for school students. Zumi trains the skills both of them test.',
  },
  {
    q: 'Which programming languages can I use?',
    a: 'Lessons teach Python. Contest problems accept Python, C++, Java and JavaScript.',
  },
  {
    q: 'Do I need to install anything?',
    a: 'No. Everything runs in your browser, including your code, which is run and graded for you.',
  },
];

function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Section style={{ paddingVertical: 72, backgroundColor: '#F7FBFE' }} inner={{ maxWidth: 780 }}>
      <SectionHeading kicker="FAQ" title="Questions, answered" />
      <View style={{ gap: spacing.md }}>
        {FAQS.map((item, index) => {
          const expanded = open === index;
          return (
            <Pressable
              key={item.q}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              onPress={() => setOpen(expanded ? null : index)}
              style={[styles.faq, expanded && { borderColor: BLUE }]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Text style={[styles.h3, { flex: 1, fontSize: 17 }]}>{item.q}</Text>
                <Text style={{ fontSize: 22, color: BLUE, fontWeight: '800' }}>{expanded ? '−' : '+'}</Text>
              </View>
              {expanded ? <Text style={[styles.body, { marginTop: spacing.sm }]}>{item.a}</Text> : null}
            </Pressable>
          );
        })}
      </View>
    </Section>
  );
}

function FinalCta({ wide }: { wide: boolean }) {
  return (
    <Section style={{ paddingVertical: 72 }}>
      <View style={[styles.cta, { flexDirection: wide ? 'row' : 'column' }]}>
        <Mascot mood="cheer" size={wide ? 170 : 140} />
        <View style={{ flex: wide ? 1 : undefined, gap: spacing.md, alignItems: wide ? 'flex-start' : 'center' }}>
          <Text style={[styles.h2, { color: colors.white, textAlign: wide ? 'left' : 'center' }]}>Ready to start your streak?</Text>
          <Text style={[styles.lead, { color: 'rgba(255,255,255,0.92)', textAlign: wide ? 'left' : 'center' }]}>
            Your first lesson takes about five minutes.
          </Text>
          <Pressable accessibilityRole="button" onPress={goRegister} style={({ pressed }) => [styles.ctaButton, pressed && { transform: [{ translateY: 2 }] }]}>
            <Text style={styles.ctaButtonText}>GET STARTED</Text>
          </Pressable>
        </View>
      </View>
    </Section>
  );
}

function Footer() {
  return (
    <Section style={{ backgroundColor: INK, paddingVertical: spacing.xl, marginTop: 'auto' }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
        <Wordmark size={22} light />
        <View style={{ flexDirection: 'row', gap: spacing.lg }}>
          <Pressable onPress={goRegister}>
            <Text style={styles.footLink}>Get started</Text>
          </Pressable>
          <Pressable onPress={goLogin}>
            <Text style={styles.footLink}>Sign in</Text>
          </Pressable>
        </View>
        <Text style={{ color: '#7C93AD', fontSize: 13, fontWeight: '600' }}>© {new Date().getFullYear()} Zumi. Learn to code, then compete.</Text>
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.md },
  navLink: { fontFamily: uiFont, fontSize: 15, fontWeight: '800', color: colors.textMuted },
  eyebrow: { backgroundColor: SKY, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 6 },
  eyebrowText: { color: BLUE_DARK, fontWeight: '900', fontSize: 12, letterSpacing: 1.2 },
  h1: { fontWeight: '900', color: INK, letterSpacing: -1.5 },
  h2: { fontFamily: uiFont, fontSize: 34, lineHeight: 40, fontWeight: '900', color: INK, letterSpacing: -1 },
  h3: { fontFamily: uiFont, fontSize: 19, fontWeight: '800', color: INK },
  lead: { fontFamily: uiFont, fontSize: 18, lineHeight: 27, color: '#4B5B6E', fontWeight: '500' },
  body: { fontFamily: uiFont, fontSize: 15, lineHeight: 22, color: '#5B6B7E', fontWeight: '500' },
  fine: { fontFamily: uiFont, fontSize: 13, color: colors.textFaint, fontWeight: '600' },
  kicker: { fontFamily: uiFont, fontSize: 13, fontWeight: '900', color: BLUE, letterSpacing: 1.6 },
  floatCard: { backgroundColor: '#0F172A', borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10, shadowColor: '#0B2540', shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  codeLine: { fontFamily: Platform.select({ web: 'ui-monospace, SFMono-Regular, Menlo, monospace', default: 'monospace' }), fontSize: 13, color: '#E2E8F0' },
  pill: { borderWidth: 2, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.white },
  pillText: { fontWeight: '900', fontSize: 13 },
  stepCard: { backgroundColor: colors.white, borderWidth: 2, borderColor: '#E8EEF4', borderBottomWidth: 5, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.md },
  stepIcon: { width: 60, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  stepNumber: { fontFamily: uiFont, fontSize: 34, fontWeight: '900', color: '#E3EAF1' },
  bulletIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: SKY, alignItems: 'center', justifyContent: 'center' },
  phone: { width: 300, height: 470, borderRadius: 36, borderWidth: 8, borderColor: INK, backgroundColor: colors.white, padding: spacing.md, overflow: 'hidden' },
  miniBanner: { borderRadius: radius.md, padding: spacing.md, borderBottomWidth: 4 },
  miniBannerUnit: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  miniBannerTitle: { color: colors.white, fontSize: 18, fontWeight: '900' },
  startBubble: { borderWidth: 2, borderColor: '#E5E7EB', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3, marginBottom: 4, backgroundColor: colors.white },
  miniRing: { padding: 3, borderRadius: 40, borderWidth: 3, borderColor: 'transparent' },
  miniNode: { width: 56, height: 50, borderRadius: 28, borderBottomWidth: 5, alignItems: 'center', justifyContent: 'center' },
  editor: { width: '100%', maxWidth: 480, backgroundColor: '#0F172A', borderRadius: radius.lg, overflow: 'hidden', shadowColor: '#0B2540', shadowOpacity: 0.25, shadowRadius: 30, shadowOffset: { width: 0, height: 16 } },
  editorBar: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: spacing.md, paddingVertical: 12, backgroundColor: '#1E293B' },
  editorTitle: { color: '#94A3B8', fontSize: 12, fontWeight: '700', marginLeft: spacing.sm },
  dot: { width: 11, height: 11, borderRadius: 6 },
  results: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  resultChip: { flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: '#14301F', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  passBar: { backgroundColor: '#16A34A', paddingVertical: 12, alignItems: 'center' },
  motiveCard: { backgroundColor: colors.white, borderWidth: 2, borderColor: '#E8EEF4', borderBottomWidth: 5, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.sm },
  helper: { alignItems: 'center', gap: spacing.xl, backgroundColor: SKY, borderRadius: 28, padding: spacing.xl },
  faq: { backgroundColor: colors.white, borderWidth: 2, borderColor: '#E8EEF4', borderRadius: radius.lg, padding: spacing.lg },
  cta: { alignItems: 'center', gap: spacing.xl, backgroundColor: BLUE, borderRadius: 28, padding: spacing.xl, paddingVertical: 40, borderBottomWidth: 8, borderBottomColor: BLUE_DARK },
  ctaButton: { backgroundColor: colors.white, borderRadius: radius.md, paddingHorizontal: 32, paddingVertical: 16, borderBottomWidth: 5, borderBottomColor: '#CFE9F7' },
  ctaButtonText: { color: BLUE, fontWeight: '900', fontSize: 16, letterSpacing: 1 },
  footLink: { color: '#C6D4E3', fontSize: 14, fontWeight: '700' },
});
