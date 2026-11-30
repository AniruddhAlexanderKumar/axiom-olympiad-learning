/**
 * Runs a reference solution for every coding question and problem against
 * Judge0 to prove the hidden tests are correct. Uses JUDGE0_URL (or the public
 * Judge0 CE instance when unset):  npm --prefix server run verify:content
 */
import { getContent } from '../src/content.js';
import { runTests } from '../src/judge0.js';

const REFERENCE: Record<string, string> = {
  "print3-5-frq": "name = input()\nprint(f\"Hello, {name}!\")\n",
  "var3-5-frq": "a = int(input())\nb = int(input())\nprint(a + b)\nprint(a * b)\n",
  "cond3-5-frq": "n = int(input())\nif n > 0:\n    print(\"positive\")\nelif n < 0:\n    print(\"negative\")\nelse:\n    print(\"zero\")\n",
  "loop3-5-frq": "n = int(input())\nfor k in range(1, 6):\n    print(f\"{n} x {k} = {n * k}\")\n",
  "fn3-5-frq": "def is_even(n):\n    return n % 2 == 0\n\n\nn = int(input())\nprint(is_even(n))\n",
  "list3-5-frq": "n = int(input())\nnums = list(map(int, input().split()))\nprint(max(nums), min(nums))\n",
  "str3-5-frq": "word = input().strip().lower()\nprint(\"yes\" if word == word[::-1] else \"no\")\n",
  "dict3-5-frq": "words = input().split()\ncounts = {}\nfor w in words:\n    counts[w] = counts.get(w, 0) + 1\nbest = max(counts.values())\nfor w in words:\n    if counts[w] == best:\n        print(w)\n        break\n",
  "class3-5-frq": "class Rectangle:\n    def __init__(self, width, height):\n        self.width = width\n        self.height = height\n\n    def area(self):\n        return self.width * self.height\n\n    def perimeter(self):\n        return 2 * (self.width + self.height)\n\n\nw, h = map(int, input().split())\nr = Rectangle(w, h)\nprint(r.area())\nprint(r.perimeter())\n",
  "dict-5-frq": "print(len(set(input().strip())))",
  "fn-5-frq": "def twice_number(n):\n    return 2*n\n\nn = int(input())\nprint(twice_number(n))\n",
  "list-5-frq": "n=int(input())\nprint(max(map(int,input().split())))",
  "loop-5-frq": "n=int(input())\nprint(n*(n+1)//2)",
  "str-5-frq": "print(input().strip()[::-1])",
  "usaco-robot-path": "p=0\nfor c in input().strip():\n    p = p+1 if c=='R' else p-1 if c=='L' else p*2\nprint(p)",
  "usaco-middle-value": "n=int(input())\na=sorted(map(int,input().split()))\nprint(a[n//2])",
  "usaco-range-sums": "import sys\nd=sys.stdin.read().split()\nn,q=int(d[0]),int(d[1])\na=list(map(int,d[2:2+n]))\np=[0]\nfor x in a:p.append(p[-1]+x)\no=[]\ni=2+n\nfor _ in range(q):\n    l,r=int(d[i]),int(d[i+1]);i+=2\n    o.append(str(p[r]-p[l-1]))\nprint('\\n'.join(o))",
  "usaco-pair-target": "n,t=map(int,input().split())\na=list(map(int,input().split()))\ns=set(a)\nprint('YES' if any(t-x in s and t-x!=x for x in a) else 'NO')",
  "usaco-smallest-square": "import math\nn=int(input())\nx=math.isqrt(n)\nprint(x if x*x>=n else x+1)",
  "usaco-meetings": "n=int(input())\nm=sorted([tuple(map(int,input().split())) for _ in range(n)],key=lambda x:x[1])\nc=0;e=-10**18\nfor s,f in m:\n    if s>=e:c+=1;e=f\nprint(c)",
  "usaco-stairs": "n=int(input())\na,b=1,1\nfor _ in range(n-1):a,b=b,a+b\nprint(b)",
  "usaco-reachable": "import sys\nfrom collections import deque\nd=sys.stdin.read().split()\nr,c=int(d[0]),int(d[1])\ng=d[2:2+r]\nseen={(0,0)};q=deque([(0,0)])\nwhile q:\n    y,x=q.popleft()\n    for dy,dx in((1,0),(-1,0),(0,1),(0,-1)):\n        ny,nx=y+dy,x+dx\n        if 0<=ny<r and 0<=nx<c and g[ny][nx]=='.' and (ny,nx) not in seen:\n            seen.add((ny,nx));q.append((ny,nx))\nprint(len(seen))",
  "usaco-no-adjacent": "n=int(input())\na=list(map(int,input().split()))\ni,e=0,0\nfor x in a:i,e=e+x,max(i,e)\nprint(max(i,e,0))",
  "acsl-binary-value": "print(int(input().strip(),2))",
  "acsl-shift": "k=int(input())\nw=input().strip()\nprint(''.join(chr((ord(ch)-65+k)%26+65) for ch in w))",
};

const content = await getContent();
const targets: { id: string; tests: { stdin: string; expected: string }[]; timeLimitMs: number; memoryLimitKb: number }[] = [];
for (const lesson of content.lessons.values()) {
  for (const challenge of lesson.challenges) {
    if (challenge.type === 'frq') targets.push({ id: challenge.id, tests: challenge.tests, timeLimitMs: 2000, memoryLimitKb: 128_000 });
  }
}
for (const problem of content.problems.values()) targets.push(problem);

let failed = 0;
for (const target of targets) {
  const source = REFERENCE[target.id];
  if (!source) {
    console.log(`SKIP ${target.id}: no reference solution`);
    continue;
  }
  const run = await runTests({ language: 'python', source, tests: target.tests, timeLimitMs: target.timeLimitMs, memoryLimitKb: target.memoryLimitKb });
  const ok = run.passed === run.total;
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${target.id} ${run.passed}/${run.total}`);
}
if (failed > 0) {
  console.error(`${failed} item(s) have tests that the reference solution fails.`);
  process.exit(1);
}
console.log('All hidden tests agree with the reference solutions.');
