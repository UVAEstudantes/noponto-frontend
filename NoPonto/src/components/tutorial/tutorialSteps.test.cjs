const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const filename = path.join(__dirname, "tutorialSteps.ts");
const m = new Module(filename, module);
m._compile(
  ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText,
  filename,
);
const { readProgress, writeProgress, transition, scheduleExample, KEY, EMPTY, virtualKeyboardHeight, tutorialCardBottom, tutorialCardMaxHeight, tutorialCardRegion, tutorialStepRoute } =
  m.exports;
test("persistence keeps independent flags and uses its own key", async () => {
  let saved;
  await writeProgress(
    {
      setItem: async (key, value) => {
        assert.equal(key, KEY);
        saved = value;
      },
    },
    { seen: true, completed: false, dismissed: true },
  );
  assert.deepEqual(await readProgress({ getItem: async () => saved }), {
    seen: true,
    completed: false,
    dismissed: true,
  });
});
test("missing invalid and failed storage reads recover", async () => {
  for (const raw of [null, "broken", '{"seen":"true"}'])
    assert.deepEqual(await readProgress({ getItem: async () => raw }), EMPTY);
  assert.deepEqual(
    await readProgress({
      getItem: async () => {
        throw Error("offline");
      },
    }),
    EMPTY,
  );
});
test("write failure does not reject", async () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    await assert.doesNotReject(
      writeProgress(
        {
          setItem: async () => {
            throw Error("full");
          },
        },
        EMPTY,
      ),
    );
  } finally {
    console.warn = warn;
  }
});
test("selection advances only the search and next cannot bypass selection", () => {
  assert.equal(transition("search", "next"), "search");
  assert.equal(transition("search", "selected"), "route");
  assert.equal(transition(null, "selected"), null);
  assert.equal(transition("invite", "selected"), "invite");
});
test("back skip and completion follow the journey", () => {
  assert.equal(transition("welcome", "next"), "invite");
  assert.equal(transition("invite", "next"), "search");
  assert.equal(transition("search", "back"), "invite");
  assert.equal(transition("route", "back"), "search");
  assert.equal(transition("search", "skip"), "route");
  assert.equal(transition("route", "next"), "done");
  assert.equal(transition("done", "next"), "vehiclesIntro");
});
test("example waits 25 seconds and cleanup cancels pending offer", () => {
  let callback,
    delay,
    cancelled,
    offered = false;
  const cleanup = scheduleExample(
    () => {
      offered = true;
    },
    (fn, ms) => {
      callback = fn;
      delay = ms;
      return 42;
    },
    (id) => {
      cancelled = id;
    },
  );
  assert.equal(delay, 25000);
  assert.equal(offered, false);
  callback();
  assert.equal(offered, true);
  cleanup();
  assert.equal(cancelled, 42);
});

test("example remains hidden before deadline and cancelled timer cannot offer", () => {
  let now = 0,
    pending,
    offered = 0;
  const schedule = (fn, delay) => {
    pending = { fn, due: now + delay };
    return 1;
  };
  const cancel = () => {
    pending = null;
  };
  const tick = (ms) => {
    now += ms;
    if (pending && now >= pending.due) {
      const fn = pending.fn;
      pending = null;
      fn();
    }
  };
  const cleanup = scheduleExample(() => offered++, schedule, cancel);
  tick(24999);
  assert.equal(offered, 0);
  tick(1);
  assert.equal(offered, 1);
  const stop = scheduleExample(() => offered++, schedule, cancel);
  tick(10000);
  stop();
  tick(25000);
  assert.equal(offered, 1);
  cleanup();
});


test("chapter five persistence rejects foreign sections and invalid resume targets", async () => {
  const result = await readProgress({getItem: async () => JSON.stringify({seen: true, chapters: [1,4,5,99], radarSections: ["5A", "bad", "5C"], radarResume: "search"})});
  assert.deepEqual(result.chapters, [1,4,5]);
  assert.deepEqual(result.radarSections, ["5A", "5C"]);
  assert.equal(result.radarResume, undefined);
  assert.equal(m.exports.radarBlocked("radarLines"), false);
  assert.equal(m.exports.radarBlocked("lineColor"), true);
  assert.equal(transition("linesDone", "next"), "radarIntro");
  assert.equal(transition("radarIntro", "back"), "linesDone");
});


test("full journey persistence keeps six chapters, skipped steps and manual replay separate", async () => {
  const saved = {seen: true, completed: true, dismissed: true, chapters: [1,2,3,4,5,6], radarSections: ["5A", "5B", "5C"], presentationFinished: true, journeyFinished: true, skippedSteps: ["vehicle"], manualReplays: 3};
  assert.deepEqual(await readProgress({getItem: async () => JSON.stringify(saved)}), saved);
  for (const step of ["transportIntro", "transportFilters", "transportBrt", "transportRail", "railStatus", "transportMap", "journeyDone"]) assert.equal(m.exports.radarBlocked(step), true);
  assert.equal(m.exports.radarBlocked("voicePreview"), false);
  assert.equal(m.exports.radarBlocked(null), false);
});

test("remover linha durante explicação avança sem reiniciar busca nem apagar progresso", () => {
  const vm = require("node:vm");
  const filename = path.join(__dirname, "TutorialProvider.tsx");
  const source = ts.createSourceFile(filename, fs.readFileSync(filename, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let effect;
  function visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(source) === "useEffect" && node.arguments[0]?.getText(source).includes("linePanelStep(step) && !lineContext")) effect = node.arguments[0].getText(source);
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(effect);
  const calls = [];
  const execute = step => vm.runInNewContext("(" + ts.transpileModule(effect, {}).outputText.trim().replace(/;$/, "") + ")()", {
    step, lineContext: null, linePanelStep: step => step === "lineRemove", setStep: value => calls.push(value), setResumeVehicles: value => calls.push(value),
  });
  execute("lineRemove");
  assert.deepEqual(calls, ["lineTab"]);
  calls.length = 0;
  execute(null);
  assert.deepEqual(calls, []);
});

test("card do tutorial fica acima do teclado virtual aberto", () => {
  // Dois teclados montados: vale o mais alto; fechado reporta zero.
  assert.equal(virtualKeyboardHeight({ "busca-mapa": 276, linhas: 0 }), 276);
  assert.equal(virtualKeyboardHeight({ "busca-mapa": 0, linhas: 0 }), 0);
  assert.equal(virtualKeyboardHeight({}), 0);
  // Sem teclado, o bottom padrao nao muda; com teclado, o card sobe para
  // acima dele em vez de cobrir as teclas.
  assert.equal(tutorialCardBottom(98, 0), 98);
  assert.equal(tutorialCardBottom(98, 276), 284);
  assert.equal(tutorialCardBottom(300, 276), 300);
});

test("capitulo 7 liga Radar Programado, reporte, Rotinas e Perfil apos o 6", () => {
  const { chapterOf, tutorialStepRoute, tutorialPresentation } = m.exports;
  assert.equal(transition("journeyDone", "next"), "scheduledIntro");
  assert.equal(transition("scheduledIntro", "back"), "journeyDone");
  const ordem = ["scheduledIntro", "scheduledList", "scheduledHow", "reportIntro", "reportHow", "reportFields", "routinesIntro", "routinesFeedback", "profileIntro", "profileFeedback", "chapter7Done"];
  ordem.forEach((step, i) => {
    assert.equal(chapterOf(step), 7);
    assert.equal(transition(step, "next"), ordem[i + 1] ?? null);
    assert.equal(tutorialPresentation(step, false).progress, i);
  });
  assert.equal(transition("profileIntro", "back"), "routinesFeedback");
  assert.equal(tutorialStepRoute("routinesIntro"), "/favoritos");
  assert.equal(tutorialStepRoute("routinesFeedback"), "/favoritos");
  assert.equal(tutorialStepRoute("profileFeedback"), "/perfil");
  assert.equal(tutorialStepRoute("scheduledHow"), "/favoritos");
  assert.equal(tutorialStepRoute(null), null);
});

test("persistencia aceita o capitulo 7 sem perder os anteriores", async () => {
  const saved = { seen: true, completed: true, dismissed: false, chapters: [1, 2, 3, 4, 5, 6, 7, 99] };
  const lido = await readProgress({ getItem: async () => JSON.stringify(saved) });
  assert.deepEqual(lido.chapters, [1, 2, 3, 4, 5, 6, 7]);
});

test("chapter seven steps route to their screens and report card stays clear of the flag", () => {
  assert.equal(tutorialStepRoute("routinesIntro"), "/favoritos");
  assert.equal(tutorialStepRoute("profileFeedback"), "/perfil");
  assert.equal(tutorialStepRoute("scheduledIntro"), "/favoritos");
  assert.equal(tutorialCardRegion("reportIntro"), "top");
  assert.equal(tutorialCardRegion("reportHow"), "top");
  assert.equal(tutorialCardRegion("reportFields"), "top");
});

test("card cresce para caber o texto sem cobrir teclado nem controles", () => {
  const base = { docked: false, frameHeight: 800, windowHeight: 800, topInset: 24, bottomInset: 16, bottom: 98, keyboardTop: null };
  // Reporte no topo: nao herda mais a faixa de 26% da folha da parada.
  assert.equal(tutorialCardMaxHeight("reportIntro", base), 460);
  assert.equal(tutorialCardMaxHeight("reportHow", base), 460);
  assert.equal(tutorialCardMaxHeight("stopDetails", base), 800 * 0.26 - 40);
  // Base e docked sobem do teto antigo de 340.
  assert.equal(tutorialCardMaxHeight("scheduledHow", base), 460);
  assert.equal(tutorialCardMaxHeight("voiceOptions", { ...base, docked: true }), 404.8);
  // Tela menor: usa o espaco real, sem passar da pilha de controles.
  const pequena = { ...base, frameHeight: 560, windowHeight: 560 };
  assert.equal(tutorialCardMaxHeight("reportIntro", pequena), 560 - 24 - 228);
  assert.ok(tutorialCardMaxHeight("welcome", pequena) < 460);
  assert.ok(tutorialCardMaxHeight("voiceOptions", { ...pequena, docked: true }) > 0);
  // Teclado do sistema aberto limita o card ao que fica acima dele.
  assert.equal(tutorialCardMaxHeight("reportHow", { ...base, keyboardTop: 420 }), 420 - 24 - 16);
  assert.ok(tutorialCardMaxHeight("voiceOptions", { ...base, docked: true, keyboardTop: 420 }) <= 420 - 24 - 16);
  // Teclado virtual: o bottom ja subiu, entao o teto encolhe junto.
  assert.equal(tutorialCardMaxHeight("search", { ...base, bottom: 284 }), 460);
  assert.equal(tutorialCardMaxHeight("search", { ...base, frameHeight: 640, windowHeight: 640, bottom: 284 }), 640 - 284 - 24 - 8);
  // Topo do Radar mantem o contrato de reserva com o painel da parada.
  assert.equal(tutorialCardMaxHeight("radarStop", base), 256);
});

test("passos do Radar Programado vivem em Rotinas e so o reporte abre modal", () => {
  const { chapter7ModalHost, chapter7AutoOpenStep } = m.exports;
  assert.equal(chapter7ModalHost("scheduledIntro"), null);
  assert.equal(chapter7ModalHost("scheduledList"), null);
  assert.equal(chapter7ModalHost("scheduledHow"), null);
  assert.equal(chapter7ModalHost("routinesIntro"), null);
  assert.equal(chapter7AutoOpenStep("scheduledIntro"), false);
  assert.equal(chapter7AutoOpenStep("scheduledList"), false);
  assert.equal(chapter7AutoOpenStep("scheduledHow"), false);
  assert.equal(chapter7AutoOpenStep("reportIntro"), false);
  assert.equal(chapter7ModalHost("reportHow"), "report");
  assert.equal(chapter7ModalHost("reportFields"), "report");
  assert.equal(chapter7AutoOpenStep("reportHow"), true);
  assert.equal(chapter7AutoOpenStep("reportFields"), true);
});

test("cada passo do capitulo 7 abre so o modal do proprio assunto", () => {
  const { chapter7AutoOpenHost, CHAPTER7_STEPS } = m.exports;
  // Regressao: reportHow/reportFields reabriam o Radar Programado porque a
  // abertura automatica nao conferia o host, e ele seguia aberto em
  // Rotinas e Perfil.
  const esperado = {
    scheduledIntro: null,
    scheduledList: null,
    scheduledHow: null,
    reportIntro: null,
    reportHow: "report",
    reportFields: "report",
    routinesIntro: null,
    routinesFeedback: null,
    profileIntro: null,
    profileFeedback: null,
    chapter7Done: null,
  };
  for (const passo of CHAPTER7_STEPS)
    assert.equal(chapter7AutoOpenHost(passo), esperado[passo], passo);
  // O Radar vive em Rotinas sem modal; quem hospeda o modal do reporte
  // usa o host, nao so "passo de abertura".
  const radar = fs.readFileSync(path.join(__dirname, "../mapaComponents/radarProgramado.tsx"), "utf8");
  assert.doesNotMatch(radar, /<Modal/);
  assert.match(radar, /router\.navigate\('\/favoritos'\)/);
  const bandeira = fs.readFileSync(path.join(__dirname, "../BotaoReporteFlutuante.tsx"), "utf8");
  assert.match(bandeira, /chapter7AutoOpenHost\(passoTutorial\) === 'report'/);
});
