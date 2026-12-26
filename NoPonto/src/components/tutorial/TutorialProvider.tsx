import { registrarAcaoConquista } from "@/src/features/conquistas/acoesConquistas";
import { acceptsTutorialEvent } from "./tutorialMapContract";
import type {
  TutorialMapEvent,
  TutorialMapRequest,
} from "./tutorialMapContract";
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
  useMemo,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { resolveInitialLocation } from "./initialLocation";
import {
  buscarExemploProximo,
  EXEMPLO_PADRAO,
  type ExemploTutorial,
} from "./tutorialExample";
import { api } from "@/src/services/api";
import { router, usePathname } from "expo-router";
import { AccessibilityInfo, AppState, Keyboard } from "react-native";
import {
  radarSection,
  transportSearchStep,
  EMPTY,
  writeProgress,
  readProgress,
  transition,
  scheduleExample,
  type Step,
  chapterOf,
  unionTargets,
  linePanelStep,
  tutorialStepRoute,
  type Chapter7Host,
} from "./tutorialSteps";
export type Rect = { x: number; y: number; width: number; height: number };
function useController() {
  const [step, setStep] = useState<Step>(null);
  const [foreground, setForeground] = useState(
    AppState.currentState === "active",
  );

  const [replayRequested, setReplayRequested] = useState<Step>(null);
  const [pendingStep, setPendingStep] = useState<Step>(null);
  const [ready, setReady] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const initialLocationTask = useRef<Promise<Location.LocationObject | null> | null>(null);
  const [initialLocation, setInitialLocation] = useState<Location.LocationObject | null>(null);
  const [initialLocationResolved, setInitialLocationResolved] = useState(false);
  const [progress, setProgress] = useState({ ...EMPTY });
  const progressRef = useRef({ ...EMPTY });
  const [target, setTarget] = useState<Rect | null>(null);
  const [resultsTarget, setResultsTarget] = useState<Rect | null>(null);
  const [lineId, setLineId] = useState<string | null>(null);
  const [lineContext, setLineContextState] = useState<{
    lineId: string;
    lineName: string;
    modal: string;
    key: string;
    favorites?: boolean;
  } | null>(null);
  const [vehicleTarget, setVehicleTarget] = useState<Rect | null>(null);
  const [vehicleInfo, setVehicleInfo] = useState<TutorialMapEvent | null>(null);
  const [resumeVehicles, setResumeVehicles] = useState<2 | 3 | 4 | false>(
    false,
  );
  const [stopTarget, setStopTarget] = useState<Rect | null>(null);
  const [geometryVersion, setGeometryVersion] = useState(0);
  const invalidateTargets = useCallback(
    () => setGeometryVersion((value) => value + 1),
    [],
  );
  const [radarDraftPending, setRadarDraftPending] = useState(false);
  const [filterTarget, setFilterTarget] = useState<Rect | null>(null);
  const [selectedFilter, setSelectedFilter] = useState<string | null>(null);
  const filterSelected = useCallback((id: string) => setSelectedFilter(id), []);
  const [radarHost, setRadarHost] = useState<"root" | "radar" | "stopPicker" | "confirmation">("root");
  const [radarTarget, setRadarTargetState] = useState<{step: Step; host: string; rect: Rect | null} | null>(null);
  const setRadarTarget = useCallback((rect: Rect | null) => setRadarTargetState({step, host: radarHost, rect}), [step, radarHost]);
  const [lineModalOpen, setLineModalOpen] = useState(false);
  // Qual modal do capitulo 7 esta hospedando o card (formulario de
  // reporte); root quando nenhum esta aberto.
  const [chapter7Host, setChapter7Host] = useState<Chapter7Host>("root");
  const [lineTarget, setLineTargetState] = useState<{
    step: Step;
    modal: boolean;
    rect: Rect | null;
  } | null>(null);
  const setLineTarget = useCallback(
    (value: React.SetStateAction<Rect | null>) => {
      setLineTargetState((previous) => {
        const rect =
          typeof value === "function" ? value(previous?.rect ?? null) : value;
        return previous?.step === step &&
          previous.modal === lineModalOpen &&
          previous.rect === rect
          ? previous
          : { step, modal: lineModalOpen, rect };
      });
    },
    [step, lineModalOpen],
  );
  useEffect(() => {
    if (!linePanelStep(step) && step !== "lineTab") setLineTargetState(null);
  }, [step]);
  useEffect(() => {
    if (linePanelStep(step) && !lineContext) {
      if (step === "lineRemove") { setStep("lineTab"); return; }
      setResumeVehicles(4);
      setStep("search");
    }
  }, [step, lineContext]);
  useEffect(() => { if (chapterOf(step) !== 5 || !step) { setRadarHost("root"); setRadarTargetState(null); } }, [step]);
  useEffect(() => { if (chapterOf(step) !== 7 || !step) setChapter7Host("root"); }, [step]);
  const [reducedMotion, setReducedMotion] = useState(true);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReducedMotion);
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReducedMotion,
    );
    return () => sub.remove();
  }, []);
  const setLineContext = useCallback((value: typeof lineContext) => {
    setLineContextState((previous) =>
      previous?.key === value?.key ? previous : value,
    );
  }, []);
  const requestCounter = useRef(0);
  const mapRequest = useMemo<TutorialMapRequest | null>(() => {
    if (
      !foreground ||
      !lineContext ||
      !["route", "vehicle", "vehicleDetails", "stop"].includes(step ?? "")
    )
      return null;
    return {
      requestId: ++requestCounter.current,
      lineId: lineContext.lineId,
      lineName: lineContext.lineName,
      modal: lineContext.modal,
      kind: step === "route" ? "route" : step === "stop" ? "stop" : "vehicle",
      mode: step === "vehicleDetails" ? "details" : "marker",
      nativeHighlight: true,
      vehicleId: step === "vehicleDetails" ? vehicleInfo?.vehicleId : undefined,
      reducedMotion,
    };
  }, [
    step,
    lineContext,
    foreground,
    reducedMotion,
    step === "vehicleDetails" ? vehicleInfo?.vehicleId : null,
  ]);
  const requestRef = useRef(mapRequest);
  requestRef.current = mapRequest;
  const lastSequence = useRef(0);
  const measuredRequestId = useRef<number | null>(null);
  useEffect(() => {
    setVehicleTarget(null);
    lastSequence.current = 0;
  }, [mapRequest]);
  const onMapEvent = useCallback((event: TutorialMapEvent) => {
    if (
      !requestRef.current ||
      requestRef.current.kind === "route" ||
      !acceptsTutorialEvent(
        event,
        requestRef.current.requestId,
        lastSequence.current,
      )
    )
      return;
    lastSequence.current = event.sequence ?? 0;
    if (event.status === "closed") {
      setVehicleTarget(null);
      setVehicleInfo(null);
      setStep(requestRef.current.kind === "stop" ? "stop" : "vehicle");
      return;
    }
    if (event.status === "unavailable") {
      setVehicleTarget(null);
      setStep(requestRef.current?.kind === "stop" ? "noStops" : "noVehicles");
      return;
    }
    setVehicleTarget(event.rect ?? null);
    if (event.rect || (requestRef.current.nativeHighlight && event.status === "target" && event.vehicleId)) measuredRequestId.current = event.requestId;
    setVehicleInfo(event);
    if (event.status === "selected" && requestRef.current.mode === "marker")
      setStep(
        requestRef.current.kind === "stop" ? "stopDetails" : "vehicleDetails",
      );
  }, []);
  useEffect(() => {
    if (
      !foreground ||
      !["vehicle", "vehicleDetails", "stop"].includes(step ?? "")
    )
      return;
    if (!lineContext) {
      setResumeVehicles(step === "stop" || step === "stopDetails" ? 3 : 2);
      setStep("search");
      return;
    }
    // A broken/reloading WebView must still offer a way forward.
    const deadline = setTimeout(() => {
      if (
        measuredRequestId.current !== mapRequest?.requestId
      )
        setStep(
          step === "stop" || step === "stopDetails" ? "noStops" : "noVehicles",
        );
    }, 6000);
    return () => clearTimeout(deadline);
  }, [step, lineContext, foreground, mapRequest, stopTarget]);
  useEffect(() => {
    if (step !== "stopDetails") setStopTarget(null);
  }, [step, lineContext]);
  const [example, setExample] = useState(false);
  // Linha de exemplo: comeca no exemplo fixo e troca pela linha da parada
  // mais proxima quando a posicao e a rede permitem, sem travar o tutorial.
  const [exampleLine, setExampleLine] = useState<ExemploTutorial>(EXEMPLO_PADRAO);
  const exampleLookupDone = useRef(false);
  useEffect(() => {
    if (exampleLookupDone.current || !["welcome", "invite", "search"].includes(step ?? "")) return;
    exampleLookupDone.current = true;
    void (async () => {
      let coords = initialLocation?.coords ?? null;
      // Na primeira abertura a posicao inicial ja resolveu a permissao;
      // sem ela, nao vale consultar de novo so para o exemplo.
      if (!coords && initialLocationResolved) return;
      if (!coords) {
        // So usa a posicao se a permissao ja existir; o tutorial nao pede
        // permissao nova so para montar o exemplo.
        const permission = await Location.getForegroundPermissionsAsync().catch(() => null);
        if (permission?.granted) {
          const position = await Promise.race([
            Location.getCurrentPositionAsync().catch(() => null),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
          ]);
          coords = position?.coords ?? null;
        }
      }
      if (!coords) return;
      const exemplo = await buscarExemploProximo(coords, async (endpoint, params) => {
        const resposta = await api.get(endpoint, { params });
        return resposta.ok ? resposta.data : null;
      });
      if (exemplo) setExampleLine(exemplo);
    })();
  }, [step, initialLocation, initialLocationResolved]);
  const [activity, setActivity] = useState(0);
  const [searching, setSearching] = useState(false);
  const [routeAvailable, setRouteAvailable] = useState(false);
  const [exampleRequest, setExampleRequest] = useState(0);
  const pathname = usePathname();
  // Rota atual so para leitura interna: fora do valor do contexto, para a
  // troca de aba nao re-renderizar todos os consumidores do tutorial.
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const writes = useRef(Promise.resolve());
  const save = useCallback((patch: Partial<typeof EMPTY>) => {
    progressRef.current = { ...progressRef.current, ...patch };
    setProgress(progressRef.current);
    const value = { ...progressRef.current };
    writes.current = writes.current
      .catch(() => {})
      .then(() => writeProgress(AsyncStorage, value));
  }, []);
  useEffect(() => {
    if (radarSection(step)) save({radarResume: step});
  }, [step, save]);
  useEffect(() => {
    let live = true;
    void readProgress(AsyncStorage).then((value) => {
      if (live) {
        progressRef.current = value;
        setProgress(value);
        setHydrated(true);
      }
    });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (ready && hydrated && !progressRef.current.seen) {
      let live = true;
      initialLocationTask.current ??= resolveInitialLocation(AsyncStorage, Location);
      void initialLocationTask.current.then(location => {
        if (!live) return;
        setInitialLocation(location);
        setInitialLocationResolved(true);
        save({ seen: true });
        setStep("welcome");
      });
      return () => { live = false; };
    }
  }, [ready, hydrated, save]);
  const end = useCallback(() => {
    save({ dismissed: true });
    setStep(null);
    setReplayRequested(null);
    setPendingStep(null);
    setTarget(null);
    setResultsTarget(null);
    setVehicleTarget(null);
    setVehicleInfo(null);
    setStopTarget(null);
    setResumeVehicles(false);
    setSearching(false);
    setLineTargetState(null);
    setLineModalOpen(false);
    setChapter7Host("root");
    setFilterTarget(null);
    Keyboard.dismiss();
  }, [save]);
  useEffect(() => {
    if (
      step && !pendingStep &&
      pathname !== "/" &&
      !(step === "lineTab" && pathname === "/linhas") &&
      tutorialStepRoute(step) !== pathname
    )
      end();
  }, [pathname, step, pendingStep, end]);
  // Passo pendente so entra quando a rota dele chega; sem isso a guarda
  // acima encerraria o tutorial durante a troca de aba.
  useEffect(() => {
    if (!pendingStep) return;
    const route = pendingStep === "lineTab" ? "/linhas" : tutorialStepRoute(pendingStep) ?? "/";
    if (pathname === route) {
      setStep(pendingStep);
      setPendingStep(null);
    }
  }, [pendingStep, pathname]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (value) =>
      setForeground(value === "active"),
    );
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (step !== "search" || !foreground || example) return;
    return scheduleExample(() => setExample(true));
  }, [step, foreground, activity, example]);
  // Fora do passo de busca, interagir nao muda nada: sem isso cada tecla
  // da busca re-renderizava todos os consumidores do tutorial.
  const interact = useCallback(() => {
    if (step === "search") setActivity((v) => v + 1);
  }, [step]);
  const finishChapter = useCallback(
    (id: number) => {
      save({
        chapters: [...new Set([...(progressRef.current.chapters ?? []), id])],
        ...(id === 1 ? { completed: true } : {}),
      });
    },
    [save],
  );
  const advance = useCallback(
    (event: "next" | "back" | "selected" | "skip" | "demo") => {
      if (event !== "selected" && !transportSearchStep(step)) Keyboard.dismiss();
      if (event === "skip" && step) save({skippedSteps: [...new Set([...(progressRef.current.skippedSteps ?? []), step])]});
      if (event === "skip" && step === "search" && resumeVehicles) {
        setResumeVehicles(false);
        setStep(
          resumeVehicles === 4
            ? "lineTab"
            : resumeVehicles === 3
              ? "noStops"
              : "noVehicles",
        );
        return;
      }
      if (event === "selected" && step === "search" && resumeVehicles) {
        setResumeVehicles(false);
        setStep(
          resumeVehicles === 4
            ? "linesIntro"
            : resumeVehicles === 3
              ? "stopsIntro"
              : "vehiclesIntro",
        );
        return;
      }
      const next = transition(step, event);
      if (next === "done") finishChapter(1);
      if (next === "vehiclesDone" && !(step === "vehiclesIntro" && event === "skip")) finishChapter(2);
      if (next === "stopsDone") finishChapter(3);
      if (next === "linesDone") finishChapter(4);
      if (next === "journeyDone" && event !== "back") finishChapter(6);
      if (next === "chapter7Done" && event !== "back") finishChapter(7);
      const section = radarSection(step);
      if (event !== "back" && section && (section !== radarSection(next) || next === "radarChapterDone")) {
        const sections = [...new Set([...(progressRef.current.radarSections ?? []), section])];
        save({radarSections: sections});
        if (["5A", "5B", "5C"].every(id => sections.includes(id))) finishChapter(5);
      }

      const route = next === "lineTab" ? "/linhas" : tutorialStepRoute(next) ?? "/";
      if (next && route !== pathnameRef.current) {
        setPendingStep(next);
        router.navigate(route);
        return;
      }
      setStep(next);
    },
    [step, resumeVehicles, finishChapter, save],
  );
  const start = useCallback(() => {
    router.navigate("/");
    setTarget(null);
    setExample(false);
    setActivity((v) => v + 1);
    setStep("search");
  }, []);
  const replay = useCallback((chapter?: 1 | 2 | 3 | 4 | 5 | 6 | 7, section?: "5A" | "5B" | "5C") => {
    setStep(null);
    setTarget(null);
    setSearching(false);
    setLineTargetState(null);
    setLineModalOpen(false);
    setResumeVehicles(false);
    save({manualReplays: (progressRef.current.manualReplays ?? 0) + 1});
    setReplayRequested(
      chapter === 7 ? "scheduledIntro" : chapter === 6 ? "transportIntro" : chapter === 5 ? (section === "5A" ? "radarIntro" : section === "5B" ? "notificationIntro" : section === "5C" ? "voiceIntro" : (progressRef.current.chapters?.includes(5) ? "radarIntro" : progressRef.current.radarResume ?? "radarIntro")) : chapter === 1
        ? "search"
        : chapter === 2
          ? "vehiclesIntro"
          : chapter === 3
            ? "stopsIntro"
            : chapter === 4
              ? "linesIntro"
              : "welcome",
    );
    router.navigate(chapter === 7 ? "/favoritos" : "/");
  }, [save]);
  useEffect(() => {
    if (replayRequested && pathname === (tutorialStepRoute(replayRequested) ?? "/")) {
      setStep(replayRequested);
      setReplayRequested(null);
    }
  }, [replayRequested, pathname]);
  const stopSelected = useCallback(
    () => setStep((current) => transition(current, "stopSelected")),
    [],
  );
  const stopClosed = useCallback(() => {
    setStopTarget(null);
    setStep((current) => (current === "stopDetails" ? "stop" : current));
  }, []);
  const complete = useCallback(() => {
      if (step === "chapter7Done") { void registrarAcaoConquista({ tipo: "tutorial" }); save({presentationFinished: true, ...([1,2,3,4,5,6,7].every(id => progressRef.current.chapters?.includes(id)) ? {journeyFinished: true} : {})}); }
      if (pathnameRef.current !== "/") router.navigate("/");
      setFilterTarget(null);
      setPendingStep(null);
      setStep(null);
      setVehicleInfo(null);
      setTarget(null);
      setResultsTarget(null);
      setVehicleTarget(null);
      setStopTarget(null);
      setResumeVehicles(false);
      setSearching(false);
      setLineTargetState(null);
      setLineModalOpen(false);
      setChapter7Host("root");
  }, [step, save]);
  const openTutorials = useCallback(() => { complete(); router.navigate("/configuracao"); }, [complete]);
  const openLines = useCallback(() => router.navigate("/linhas"), []);
  const openRoutines = useCallback(() => router.navigate("/favoritos"), []);
  const openProfile = useCallback(() => router.navigate("/perfil"), []);
  const useExample = useCallback(() => {
    setExampleRequest((v) => v + 1);
    interact();
  }, [interact]);
  // Valor memoizado e sem pathname: trocar de aba nao re-renderiza Mapa e
  // Linhas inteiras pelo contexto do tutorial.
  return useMemo(() => ({
    radarDraftPending, setRadarDraftPending,
    filterTarget, setFilterTarget, selectedFilter,
    filterSelected,
    openTutorials,
    radarHost, setRadarHost, setRadarTarget,
    chapter7Host, setChapter7Host,
    reducedMotion,
    geometryVersion,
    invalidateTargets,
    lineModalOpen,
    lineFavoritesView: lineContext?.favorites === true,
    setLineModalOpen,
    setLineTarget,
    openLines,
    pendingStep,
    openRoutines,
    openProfile,
    setStopTarget,
    stopSelected,
    stopClosed,
    chapter: chapterOf(step),
    lineId,
    setLineId,
    setLineContext,
    lineContext,
    resultsTarget,
    setResultsTarget,
    mapRequest,
    onMapEvent,
    vehicleInfo,
    spotlight: null,
    progress,
    searching,
    setSearching,
    routeAvailable,
    setRouteAvailable,
    replay,
    step,
    ready,
    setReady,
    initialLocation,
    initialLocationPending: ready && hydrated && !progress.seen && !initialLocationResolved,
    target,
    setTarget,
    example,
    exampleLine,
    exampleRequest,
    interact,
    advance,
    start,
    end,
    useExample,
    complete,
  }), [
    radarDraftPending, filterTarget, selectedFilter, filterSelected,
    openTutorials, radarHost, setRadarTarget, chapter7Host, reducedMotion,
    geometryVersion, invalidateTargets, lineModalOpen, lineContext,
    setLineTarget, openLines, pendingStep, openRoutines, openProfile,
    step, lineId, setLineContext, resultsTarget, mapRequest, onMapEvent,
    vehicleInfo, progress, searching, routeAvailable, replay, ready,
    initialLocation, hydrated, initialLocationResolved, target, example,
    exampleLine, exampleRequest, interact, advance, start, end, useExample,
    complete,
  ]);
}
const Context = createContext<ReturnType<typeof useController> | null>(null);
// Rota em contexto separado: so o overlay consome, sem re-renderizar os
// demais consumidores do tutorial a cada troca de aba.
const RotaContext = createContext("/");
export function TutorialProvider({ children }: React.PropsWithChildren) {
  const value = useController();
  const pathname = usePathname();
  return (
    <Context.Provider value={value}>
      <RotaContext.Provider value={pathname}>{children}</RotaContext.Provider>
    </Context.Provider>
  );
}
export function useRotaTutorial() {
  return useContext(RotaContext);
}
export function useTutorial() {
  const value = useContext(Context);
  if (!value) throw new Error("TutorialProvider ausente");
  return value;
}
