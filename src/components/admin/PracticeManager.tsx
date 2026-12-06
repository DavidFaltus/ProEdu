import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Plus, Upload, Download, Trash2, Edit2, BookOpen, HelpCircle, CheckCircle2, 
  FileText, Sparkles, ChevronDown, ChevronRight, X, AlertCircle, Play, Lightbulb, FileSpreadsheet,
  Image as ImageIcon, Eye, EyeOff, AlertTriangle, Loader2, SlidersHorizontal, MoreVertical,
  GripVertical, ArrowUp, ArrowDown, RotateCcw, Check
} from 'lucide-react';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Input } from '../ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog';
import { 
  DropdownMenu, 
  DropdownMenuTrigger, 
  DropdownMenuContent, 
  DropdownMenuGroup,
  DropdownMenuItem, 
  DropdownMenuSeparator, 
  DropdownMenuLabel 
} from '../ui/dropdown-menu';
import { toast } from 'sonner';
import { 
  getTopics, getSubtopics, getQuestionsForSubtopic, getAllQuestionsGroupedBySubtopic, getQuestionById,
  getAllMaterials, clearDuplicatePairedMaterial, normalizeSubjectName,
  saveTopic, deleteTopic, saveSubtopic, deleteSubtopic, 
  setTopicVisibility, setSubtopicVisibility,
  saveQuestion, deleteQuestion, deleteQuestionsBulk, seedInitialPracticeData, PREDEFINED_SUBJECTS,
  updateTopicsOrder, updateSubtopicsOrder,
  uploadMaterial, fetchMaterialStatus, LEARNING_SHEETS_COLLECTION,
  ExistingMaterialItem, cleanStudyStep,
  parsePracticeQuestionsExcelFile, importPracticeQuestionsToFirestore, exportPracticeQuestionsToExcel,
  parseStudyStepsExcelFile, importStudyStepsToFirestore,
  PracticeExcelParseResult, StudyExcelParseResult,
  PracticeImportStats, StudyImportStats
} from '../../services/practiceService';
import { PracticeTopic, PracticeSubtopic, PracticeQuestion, QuestionType, StudyStep, PracticeConfig } from '../../types';
import { auth, db, storage } from '../../lib/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import PdfSvgDropzone, { DropzoneFileResult } from './PdfSvgDropzone';
import { convertFileToSvg, svgStringToDataUrl, isPdfResource } from '../../utils/pdfToSvg';
import { sanitizeSvg, sanitizeSafeUrl } from '../../utils/svgUtils';
import { MathRenderer } from '../common/MathRenderer';
import InlineStudyMedia from '../common/InlineStudyMedia';
import QuickFormulaToolbar from './QuickFormulaToolbar';
import { validateLatexSyntax } from '../../utils/mathPreprocessor';
import { BookCyanIcon, MaterialYellowIcon, CorrectCyanIcon, BulbYellowIcon } from '../common/CustomIcon';

interface PracticeManagerProps {
  userId: string;
}

const resolveDeepLinkSubject = (raw?: string | null): 'Matematika' | 'Čeština' | null => {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  if (trimmed === 'Matematika' || trimmed === 'Čeština') return trimmed;
  const clean = trimmed.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (clean.includes('mat') || clean.includes('cesk') || clean.includes('cest') || clean.includes('cj')) {
    return normalizeSubjectName(trimmed);
  }
  return null;
};

export default function PracticeManager({ userId }: PracticeManagerProps) {
  const effectiveUserId = userId || auth.currentUser?.uid || '';
  const [searchParams, setSearchParams] = useSearchParams();
  const deepLinkSubject = searchParams.get('subject')?.trim() || '';
  const deepLinkTopicId = searchParams.get('topicId')?.trim() || '';
  const deepLinkSubtopicId = searchParams.get('subtopicId')?.trim() || '';
  const deepLinkQuestionId = searchParams.get('questionId')?.trim() || '';

  const [activeSubject, setActiveSubject] = useState<'Matematika' | 'Čeština'>(
    () => resolveDeepLinkSubject(searchParams.get('subject')) || 'Matematika'
  );
  const [loadedSubject, setLoadedSubject] = useState<'Matematika' | 'Čeština' | null>(null);
  const loadRequestIdRef = useRef(0);
  const handledDeepLinkRef = useRef<string | null>(null);
  const switchedSubjectForDeepLinkRef = useRef<string | null>(null);
  const [topics, setTopics] = useState<PracticeTopic[]>([]);
  const [subtopics, setSubtopics] = useState<PracticeSubtopic[]>([]);
  const [questionsMap, setQuestionsMap] = useState<Record<string, PracticeQuestion[]>>({});
  const [libraryMaterials, setLibraryMaterials] = useState<ExistingMaterialItem[]>([]);
  const [allSubtopicsForPairing, setAllSubtopicsForPairing] = useState<PracticeSubtopic[]>([]);
  const [selectedExportSubtopicIds, setSelectedExportSubtopicIds] = useState<Set<string>>(new Set());
  const [isExportingPractice, setIsExportingPractice] = useState(false);
  const [loading, setLoading] = useState(true);
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({});
  const [expandedSubtopics, setExpandedSubtopics] = useState<Record<string, boolean>>({});

  // Reordering state for topics
  const [hasReorderChanges, setHasReorderChanges] = useState<boolean>(false);
  const [isSavingOrder, setIsSavingOrder] = useState<boolean>(false);
  const [originalTopics, setOriginalTopics] = useState<PracticeTopic[]>([]);
  const [draggedTopicId, setDraggedTopicId] = useState<string | null>(null);
  const [dragOverTopicId, setDragOverTopicId] = useState<string | null>(null);

  // Reordering state for subtopics
  const [draggedSubtopicId, setDraggedSubtopicId] = useState<string | null>(null);
  const [dragOverSubtopicId, setDragOverSubtopicId] = useState<string | null>(null);
  const [isSavingSubtopicOrder, setIsSavingSubtopicOrder] = useState<boolean>(false);

  // Modals state
  const [isTopicModalOpen, setIsTopicModalOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<Partial<PracticeTopic> | null>(null);

  const [isSubtopicModalOpen, setIsSubtopicModalOpen] = useState(false);
  const [editingSubtopic, setEditingSubtopic] = useState<Partial<PracticeSubtopic> | null>(null);
  const [subtopicParentTopicId, setSubtopicParentTopicId] = useState<string>('');
  const [isStudyContentModalOpen, setIsStudyContentModalOpen] = useState(false);
  const [editingStudySubtopic, setEditingStudySubtopic] = useState<Partial<PracticeSubtopic> | null>(null);
  const [studyDropFile, setStudyDropFile] = useState<DropzoneFileResult | null>(null);
  const [studyFileCleared, setStudyFileCleared] = useState(false);
  const [isSavingStudyContent, setIsSavingStudyContent] = useState(false);
  const [studyUploadStatusBySubtopic, setStudyUploadStatusBySubtopic] = useState<
    Record<string, { status: 'uploading' | 'processing' | 'error'; materialId?: string; message?: string }>
  >({});
  const studyListenersRef = React.useRef<Record<string, () => void>>({});

  useEffect(() => {
    return () => {
      Object.values(studyListenersRef.current).forEach(unsub => unsub());
      studyListenersRef.current = {};
    };
  }, []);

  const [isPracticeConfigModalOpen, setIsPracticeConfigModalOpen] = useState(false);
  const [configuringSubtopic, setConfiguringSubtopic] = useState<PracticeSubtopic | null>(null);
  const [practiceConfigForm, setPracticeConfigForm] = useState<{
    easyCount: number;
    mediumCount: number;
    hardCount: number;
  }>({ easyCount: 0, mediumCount: 0, hardCount: 0 });

  const [isQuestionModalOpen, setIsQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Partial<PracticeQuestion> | null>(null);
  const [questionParentSubtopic, setQuestionParentSubtopic] = useState<PracticeSubtopic | null>(null);

  // Bulk question selection state per subtopic
  const [selectedQuestionsBySubtopic, setSelectedQuestionsBySubtopic] = useState<Record<string, string[]>>({});
  const lastSelectedIdxBySubtopic = React.useRef<Record<string, number>>({});

  // Deletion confirmation modal state
  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    type: 'topic' | 'subtopic' | 'question' | 'questions-bulk';
    id: string;
    ids?: string[];
    title: string;
    details?: string;
    previewItems?: string[];
  }>({
    isOpen: false,
    type: 'topic',
    id: '',
    title: '',
  });
  const [isDeleting, setIsDeleting] = useState(false);

  // Excel import state - Procvičování
  const [isPracticeModalOpen, setIsPracticeModalOpen] = useState(false);
  const [practiceFile, setPracticeFile] = useState<File | null>(null);
  const [practiceParsed, setPracticeParsed] = useState<PracticeExcelParseResult | null>(null);
  const [isImportingPractice, setIsImportingPractice] = useState(false);
  const [practiceProgressMsg, setPracticeProgressMsg] = useState('');
  const [practiceStats, setPracticeStats] = useState<PracticeImportStats | null>(null);

  // Excel import state - Studovat
  const [isStudyModalOpen, setIsStudyModalOpen] = useState(false);
  const [studyFile, setStudyFile] = useState<File | null>(null);
  const [studyParsed, setStudyParsed] = useState<StudyExcelParseResult | null>(null);
  const [isImportingStudy, setIsImportingStudy] = useState(false);
  const [studyProgressMsg, setStudyProgressMsg] = useState('');
  const [studyStats, setStudyStats] = useState<StudyImportStats | null>(null);

  const loadData = async () => {
    const requestId = ++loadRequestIdRef.current;
    const subjectToLoad = activeSubject;
    setLoading(true);
    try {
      // Paralelní načtení témat, podtémat, všech otázek a seznamu materiálů pro párování
      const [tData, sData, allGroupedQuestions, libMats, allSubs] = await Promise.all([
        getTopics(subjectToLoad),
        getSubtopics(undefined, subjectToLoad),
        getAllQuestionsGroupedBySubtopic(),
        getAllMaterials({ includeHidden: false }).catch(() => [] as ExistingMaterialItem[]),
        getSubtopics().catch(() => [] as PracticeSubtopic[])
      ]);

      if (requestId !== loadRequestIdRef.current) return;

      setTopics(tData);
      setOriginalTopics(tData);
      setHasReorderChanges(false);
      setSubtopics(sData);
      setLibraryMaterials(libMats);
      setAllSubtopicsForPairing(allSubs);
      setSelectedExportSubtopicIds(prev => {
        if (prev.size === 0) return prev;
        const validIds = new Set(sData.map(s => s.id));
        const next = new Set(Array.from(prev).filter(id => validIds.has(id)));
        return next.size === prev.size ? prev : next;
      });

      const qMap: Record<string, PracticeQuestion[]> = {};
      for (const s of sData) {
        qMap[s.id] = allGroupedQuestions[s.id] || [];
      }
      setQuestionsMap(qMap);
      setLoadedSubject(subjectToLoad);
    } catch (err: any) {
      if (requestId !== loadRequestIdRef.current) return;
      toast.error('Chyba při načítání témat: ' + err.message);
    } finally {
      if (requestId === loadRequestIdRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    setSelectedExportSubtopicIds(new Set());
    loadData();
  }, [activeSubject]);

  // Deep-link support: /teacher?tab=practices&subject=...&topicId=...&subtopicId=...&questionId=...
  useEffect(() => {
    if (!deepLinkQuestionId) {
      handledDeepLinkRef.current = null;
      switchedSubjectForDeepLinkRef.current = null;
      return;
    }

    if (handledDeepLinkRef.current === deepLinkQuestionId) {
      return;
    }

    // 1. Switch subject first if URL explicitly specifies a valid subject
    const explicitSubject = resolveDeepLinkSubject(deepLinkSubject);
    if (
      explicitSubject &&
      explicitSubject !== activeSubject &&
      switchedSubjectForDeepLinkRef.current !== deepLinkQuestionId
    ) {
      setActiveSubject(explicitSubject);
      return;
    }

    // 2. Wait until the activeSubject's topics/subtopics/questions have finished loading
    if (loading || loadedSubject !== activeSubject) {
      return;
    }

    let cancelled = false;

    const openDeepLinkedQuestion = async () => {
      let foundQuestion: PracticeQuestion | null = null;
      if (deepLinkSubtopicId && questionsMap[deepLinkSubtopicId]) {
        foundQuestion = questionsMap[deepLinkSubtopicId].find(q => q.id === deepLinkQuestionId) || null;
      }
      if (!foundQuestion) {
        for (const list of Object.values(questionsMap)) {
          const hit = list.find(q => q.id === deepLinkQuestionId);
          if (hit) {
            foundQuestion = hit;
            break;
          }
        }
      }

      // Fallback: fetch by ID to discover subject/topic/subtopic (or when only questionId was provided)
      if (!foundQuestion) {
        try {
          foundQuestion = await getQuestionById(deepLinkQuestionId);
        } catch (err) {
          console.error('Failed to resolve deep-linked question:', err);
          foundQuestion = null;
        }
      }

      if (cancelled) return;

      if (!foundQuestion) {
        handledDeepLinkRef.current = deepLinkQuestionId;
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete('questionId');
        setSearchParams(nextParams, { replace: true });
        toast.error('Požadovaná otázka nebyla nalezena.');
        return;
      }

      // If the question belongs to the other subject, switch subject and let loadData finish
      const resolvedSubtopicId = foundQuestion.subtopicId || deepLinkSubtopicId || '';
      const subFromAll = allSubtopicsForPairing.find(s => s.id === resolvedSubtopicId) || null;
      const inferredSubject =
        resolveDeepLinkSubject(foundQuestion.subjectId) ||
        resolveDeepLinkSubject(subFromAll?.subjectId);

      if (
        inferredSubject &&
        inferredSubject !== activeSubject &&
        switchedSubjectForDeepLinkRef.current !== deepLinkQuestionId
      ) {
        switchedSubjectForDeepLinkRef.current = deepLinkQuestionId;
        setActiveSubject(inferredSubject);
        return;
      }

      // Expand matching topic & subtopic in the accordion
      const matchedSub =
        subtopics.find(s => s.id === resolvedSubtopicId) ||
        subFromAll;
      const candidateTopicId = matchedSub?.topicId || foundQuestion.topicId || deepLinkTopicId || '';
      const matchedTopic = topics.find(
        t =>
          t.id === candidateTopicId ||
          t.title === candidateTopicId ||
          (matchedSub && (matchedSub.topicId === t.id || matchedSub.topicId === t.title))
      );
      const topicIdToExpand = matchedTopic?.id || candidateTopicId;

      if (topicIdToExpand) {
        setExpandedTopics(prev => ({ ...prev, [topicIdToExpand]: true }));
      }
      if (resolvedSubtopicId) {
        setExpandedSubtopics(prev => ({ ...prev, [resolvedSubtopicId]: true }));
      }

      handledDeepLinkRef.current = deepLinkQuestionId;
      setQuestionParentSubtopic(matchedSub || null);
      setEditingQuestion(foundQuestion);
      setIsQuestionModalOpen(true);

      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('questionId');
      setSearchParams(nextParams, { replace: true });
    };

    openDeepLinkedQuestion();

    return () => {
      cancelled = true;
    };
  }, [
    deepLinkQuestionId,
    deepLinkSubject,
    deepLinkTopicId,
    deepLinkSubtopicId,
    activeSubject,
    loading,
    loadedSubject,
    topics,
    subtopics,
    questionsMap,
    allSubtopicsForPairing,
    searchParams,
    setSearchParams,
  ]);

  // Toggle topic accordion
  const toggleTopic = (topicId: string) => {
    setExpandedTopics(prev => ({ ...prev, [topicId]: !prev[topicId] }));
  };

  // Toggle subtopic questions expand
  const toggleSubtopic = (subId: string) => {
    setExpandedSubtopics(prev => ({ ...prev, [subId]: !prev[subId] }));
  };

  // Reorder handlers
  const handleMoveTopicUp = (index: number) => {
    if (index <= 0) return;
    const newTopics = [...topics];
    const temp = newTopics[index];
    newTopics[index] = newTopics[index - 1];
    newTopics[index - 1] = temp;
    setTopics(newTopics);
    setHasReorderChanges(true);
  };

  const handleMoveTopicDown = (index: number) => {
    if (index >= topics.length - 1) return;
    const newTopics = [...topics];
    const temp = newTopics[index];
    newTopics[index] = newTopics[index + 1];
    newTopics[index + 1] = temp;
    setTopics(newTopics);
    setHasReorderChanges(true);
  };

  const handleDragStart = (e: React.DragEvent, topicId: string) => {
    e.dataTransfer.setData('text/plain', topicId);
    e.dataTransfer.effectAllowed = 'move';
    setDraggedTopicId(topicId);
  };

  const handleDragOver = (e: React.DragEvent, topicId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverTopicId !== topicId) {
      setDragOverTopicId(topicId);
    }
  };

  const handleDrop = (e: React.DragEvent, targetTopicId: string) => {
    e.preventDefault();
    setDragOverTopicId(null);
    const sourceTopicId = draggedTopicId || e.dataTransfer.getData('text/plain');
    if (!sourceTopicId || sourceTopicId === targetTopicId) return;

    const sourceIndex = topics.findIndex(t => t.id === sourceTopicId);
    const targetIndex = topics.findIndex(t => t.id === targetTopicId);
    if (sourceIndex === -1 || targetIndex === -1) return;

    const newTopics = [...topics];
    const [moved] = newTopics.splice(sourceIndex, 1);
    newTopics.splice(targetIndex, 0, moved);

    setTopics(newTopics);
    setHasReorderChanges(true);
    setDraggedTopicId(null);
  };

  const handleDragEnd = () => {
    setDraggedTopicId(null);
    setDragOverTopicId(null);
  };

  const handleSaveOrder = async () => {
    setIsSavingOrder(true);
    try {
      const updates = topics.map((t, idx) => ({
        id: t.id,
        order: idx + 1
      }));
      await updateTopicsOrder(updates);
      setOriginalTopics(topics);
      setHasReorderChanges(false);
      toast.success('Pořadí témat bylo úspěšně uloženo');
    } catch (err: any) {
      toast.error('Chyba při ukládání pořadí: ' + err.message);
    } finally {
      setIsSavingOrder(false);
    }
  };

  const handleCancelReorder = () => {
    setTopics(originalTopics);
    setHasReorderChanges(false);
    toast.info('Změny pořadí témat byly zrušeny');
  };

  // --- SUBTOPIC REORDER HANDLERS ---
  const persistSubtopicOrder = async (topicId: string, reorderedTopicSubtopics: PracticeSubtopic[]) => {
    const updates = reorderedTopicSubtopics.map((s, idx) => ({
      id: s.id,
      order: idx + 1
    }));
    const orderMap = new Map(updates.map(u => [u.id, u.order]));

    // Optimistic UI update
    setSubtopics(prev =>
      prev.map(s => {
        if (orderMap.has(s.id)) {
          return { ...s, order: orderMap.get(s.id)! };
        }
        return s;
      })
    );

    setIsSavingSubtopicOrder(true);
    try {
      await updateSubtopicsOrder(updates);
      toast.success('Pořadí podtémat bylo uloženo');
    } catch (err: any) {
      console.error('Chyba při ukládání pořadí podtémat:', err);
      toast.error('Nepodařilo se uložit pořadí podtémat: ' + (err?.message || 'Neznámá chyba'));
      await loadData();
    } finally {
      setIsSavingSubtopicOrder(false);
    }
  };

  const handleMoveSubtopicUp = (topicId: string, index: number, topicSubtopics: PracticeSubtopic[]) => {
    if (index <= 0 || isSavingSubtopicOrder) return;
    const newItems = [...topicSubtopics];
    const temp = newItems[index];
    newItems[index] = newItems[index - 1];
    newItems[index - 1] = temp;
    persistSubtopicOrder(topicId, newItems);
  };

  const handleMoveSubtopicDown = (topicId: string, index: number, topicSubtopics: PracticeSubtopic[]) => {
    if (index >= topicSubtopics.length - 1 || isSavingSubtopicOrder) return;
    const newItems = [...topicSubtopics];
    const temp = newItems[index];
    newItems[index] = newItems[index + 1];
    newItems[index + 1] = temp;
    persistSubtopicOrder(topicId, newItems);
  };

  const handleDragStartSubtopic = (e: React.DragEvent, subtopicId: string, topicId: string) => {
    e.stopPropagation();
    try {
      e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'subtopic', subtopicId, topicId }));
    } catch {
      // Fallback
    }
    e.dataTransfer.effectAllowed = 'move';
    setDraggedSubtopicId(subtopicId);
  };

  const handleDragOverSubtopic = (e: React.DragEvent, subtopicId: string) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverSubtopicId !== subtopicId) {
      setDragOverSubtopicId(subtopicId);
    }
  };

  const handleDropSubtopic = (e: React.DragEvent, targetSubtopicId: string, topicId: string, topicSubtopics: PracticeSubtopic[]) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverSubtopicId(null);

    let sourceSubtopicId = draggedSubtopicId;
    try {
      const dataStr = e.dataTransfer.getData('text/plain');
      if (dataStr) {
        const parsed = JSON.parse(dataStr);
        if (parsed && parsed.type === 'subtopic' && parsed.topicId === topicId) {
          sourceSubtopicId = parsed.subtopicId;
        }
      }
    } catch {
      // Fallback to state
    }

    if (!sourceSubtopicId || sourceSubtopicId === targetSubtopicId) {
      setDraggedSubtopicId(null);
      return;
    }

    const sourceIndex = topicSubtopics.findIndex(s => s.id === sourceSubtopicId);
    const targetIndex = topicSubtopics.findIndex(s => s.id === targetSubtopicId);
    if (sourceIndex === -1 || targetIndex === -1) {
      setDraggedSubtopicId(null);
      return;
    }

    const newItems = [...topicSubtopics];
    const [moved] = newItems.splice(sourceIndex, 1);
    newItems.splice(targetIndex, 0, moved);

    setDraggedSubtopicId(null);
    persistSubtopicOrder(topicId, newItems);
  };

  const handleDragEndSubtopic = () => {
    setDraggedSubtopicId(null);
    setDragOverSubtopicId(null);
  };

  // --- TOPIC ACTIONS ---
  const handleSaveTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTopic?.title?.trim()) return;

    try {
      const isCreating = !editingTopic.id;
      const targetHidden =
        typeof editingTopic.isHidden === 'boolean'
          ? editingTopic.isHidden
          : isCreating
            ? true
            : false;

      const existingTopic = editingTopic.id
        ? topics.find(t => t.id === editingTopic.id)
        : undefined;

      const savedId = await saveTopic({
        ...editingTopic,
        isHidden: targetHidden,
        subjectId: activeSubject
      }, effectiveUserId);

      // Pokud se existující skryté téma odemyká a všechna jeho podtémata jsou skrytá, zviditelníme i podtémata
      if (editingTopic.id && existingTopic?.isHidden && !targetHidden) {
        const topicSubs = subtopics.filter(
          s => s.topicId === editingTopic.id || s.topicId === existingTopic.title
        );
        if (topicSubs.length > 0 && topicSubs.every(s => s.isHidden)) {
          await setTopicVisibility(
            editingTopic.id,
            false,
            topicSubs.map(s => s.id),
            effectiveUserId
          );
        }
      }

      toast.success(
        isCreating
          ? targetHidden
            ? 'Téma vytvořeno (výchozí stav: skryté)'
            : 'Téma vytvořeno a zviditelněno'
          : 'Téma upraveno'
      );
      setIsTopicModalOpen(false);
      setEditingTopic(null);
      await loadData();
      if (savedId) {
        setExpandedTopics(prev => ({ ...prev, [savedId]: true }));
      }
    } catch (err: any) {
      toast.error('Chyba při ukládání: ' + err.message);
    }
  };

  const handleToggleTopicVisibility = async (topic: PracticeTopic) => {
    const nextHidden = !topic.isHidden;
    const topicSubs = subtopics.filter(
      s => s.topicId === topic.id || s.topicId === topic.title
    );
    const shouldUnhideAllSubs =
      !nextHidden && topicSubs.length > 0 && topicSubs.every(s => s.isHidden);
    const subIdsToUnhide = shouldUnhideAllSubs ? topicSubs.map(s => s.id) : [];

    // Optimistic UI update
    setTopics(prev =>
      prev.map(t => (t.id === topic.id ? { ...t, isHidden: nextHidden } : t))
    );
    setOriginalTopics(prev =>
      prev.map(t => (t.id === topic.id ? { ...t, isHidden: nextHidden } : t))
    );
    if (shouldUnhideAllSubs) {
      const subIdSet = new Set(subIdsToUnhide);
      setSubtopics(prev =>
        prev.map(s => (subIdSet.has(s.id) ? { ...s, isHidden: false } : s))
      );
    }

    try {
      await setTopicVisibility(topic.id, nextHidden, subIdsToUnhide, effectiveUserId);
      if (nextHidden) {
        toast.success(`Téma „${topic.title}“ bylo skryto před studenty`);
      } else if (shouldUnhideAllSubs) {
        toast.success(
          `Téma „${topic.title}“ a všechna jeho podtémata (${subIdsToUnhide.length}) jsou nyní viditelná pro studenty`
        );
      } else {
        toast.success(`Téma „${topic.title}“ je nyní viditelné pro studenty`);
      }
    } catch (err: any) {
      toast.error('Chyba při změně viditelnosti tématu: ' + err.message);
      await loadData();
    }
  };

  const handleToggleSubtopicVisibility = async (sub: PracticeSubtopic) => {
    const nextHidden = !sub.isHidden;

    // Optimistic UI update
    setSubtopics(prev =>
      prev.map(s => (s.id === sub.id ? { ...s, isHidden: nextHidden } : s))
    );

    try {
      await setSubtopicVisibility(sub.id, nextHidden, effectiveUserId);
      toast.success(
        nextHidden
          ? `Procvičování „${sub.title}“ bylo skryto před studenty`
          : `Procvičování „${sub.title}“ je nyní viditelné pro studenty`
      );
    } catch (err: any) {
      toast.error('Chyba při změně viditelnosti podtématu: ' + err.message);
      await loadData();
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm.id) return;
    setIsDeleting(true);
    try {
      if (deleteConfirm.type === 'topic') {
        await deleteTopic(deleteConfirm.id);
        toast.success(`Téma "${deleteConfirm.title}" bylo smazáno`);
      } else if (deleteConfirm.type === 'subtopic') {
        await deleteSubtopic(deleteConfirm.id);
        toast.success(`Podtéma "${deleteConfirm.title}" bylo smazáno`);
      } else if (deleteConfirm.type === 'question') {
        await deleteQuestion(deleteConfirm.id);
        toast.success('Otázka byla smazána');
      } else if (deleteConfirm.type === 'questions-bulk' && deleteConfirm.ids?.length) {
        const deletedCount = await deleteQuestionsBulk(deleteConfirm.ids);
        setSelectedQuestionsBySubtopic(prev => ({
          ...prev,
          [deleteConfirm.id]: []
        }));
        toast.success(
          `Smazáno ${deletedCount} ${deletedCount === 1 ? 'otázka' : deletedCount < 5 ? 'otázky' : 'otázek'}`
        );
      }
      setDeleteConfirm(prev => ({ ...prev, isOpen: false }));
      await loadData();
    } catch (err: any) {
      toast.error('Chyba při mazání: ' + err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteTopic = (topicId: string, title: string) => {
    setDeleteConfirm({
      isOpen: true,
      type: 'topic',
      id: topicId,
      title: title,
      details: 'Budou smazána všechna podtémata i všechny obsažené otázky v tomto tématu.'
    });
  };

  // --- SUBTOPIC ACTIONS (BASIC INFO) ---
  const handleOpenNewSubtopic = (topicId: string) => {
    setSubtopicParentTopicId(topicId);
    setEditingSubtopic({
      title: '',
      description: '',
      topicId: topicId,
      subjectId: activeSubject,
      isHidden: true
    });
    setIsSubtopicModalOpen(true);
  };

  const handleOpenEditSubtopic = (sub: PracticeSubtopic) => {
    setSubtopicParentTopicId(sub.topicId);
    setEditingSubtopic({
      id: sub.id,
      title: sub.title,
      description: sub.description || '',
      topicId: sub.topicId,
      subjectId: sub.subjectId,
      isHidden: Boolean(sub.isHidden)
    });
    setIsSubtopicModalOpen(true);
  };

  const handleSaveSubtopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSubtopic?.title?.trim()) {
      toast.error('Zadejte prosím název podtématu.');
      return;
    }

    try {
      const isCreating = !editingSubtopic.id;
      const targetHidden =
        typeof editingSubtopic.isHidden === 'boolean'
          ? editingSubtopic.isHidden
          : isCreating
            ? true
            : false;

      await saveSubtopic({
        id: editingSubtopic.id,
        title: editingSubtopic.title.trim(),
        description: editingSubtopic.description?.trim() || '',
        topicId: subtopicParentTopicId,
        subjectId: activeSubject,
        isHidden: targetHidden
      }, effectiveUserId);
      toast.success(
        editingSubtopic.id
          ? 'Podtéma bylo úspěšně upraveno'
          : targetHidden
            ? 'Podtéma bylo vytvořeno (výchozí stav: skryté)'
            : 'Podtéma bylo vytvořeno a zviditelněno'
      );
      setIsSubtopicModalOpen(false);
      setEditingSubtopic(null);
      await loadData();
    } catch (err: any) {
      toast.error('Chyba při ukládání: ' + err.message);
    }
  };

  // --- STUDY CONTENT & HTML TOOLBAR ACTIONS ---
  const studyTheoryTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const stepContentTextareaRefs = React.useRef<Record<number, HTMLTextAreaElement | null>>({});
  const questionTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const [isUploadingTheoryImage, setIsUploadingTheoryImage] = useState(false);

  type HtmlTagType = 'h2' | 'h3' | 'p' | 'b' | 'i' | 'u' | 'ul' | 'a' | 'tip';

  const applyHtmlTagToTextarea = (
    textarea: HTMLTextAreaElement | null,
    currentValue: string,
    tagType: HtmlTagType,
    onUpdate: (nextValue: string) => void
  ) => {
    const current = currentValue || '';
    const start = textarea ? (textarea.selectionStart ?? current.length) : current.length;
    const end = textarea ? (textarea.selectionEnd ?? current.length) : current.length;
    const selected = current.slice(start, end);

    let textToInsert = '';
    let selectStartOffset: number | undefined;
    let selectEndOffset: number | undefined;

    switch (tagType) {
      case 'h2': {
        const inner = selected || 'Nadpis sekce';
        textToInsert = `<h2>${inner}</h2>\n`;
        selectStartOffset = 4;
        selectEndOffset = 4 + inner.length;
        break;
      }
      case 'h3': {
        const inner = selected || 'Podnadpis';
        textToInsert = `<h3>${inner}</h3>\n`;
        selectStartOffset = 4;
        selectEndOffset = 4 + inner.length;
        break;
      }
      case 'p': {
        const inner = selected || 'Text odstavce...';
        textToInsert = `<p>${inner}</p>\n`;
        selectStartOffset = 3;
        selectEndOffset = 3 + inner.length;
        break;
      }
      case 'b': {
        const inner = selected || 'tučný text';
        textToInsert = `<strong>${inner}</strong>`;
        selectStartOffset = 8;
        selectEndOffset = 8 + inner.length;
        break;
      }
      case 'i': {
        const inner = selected || 'kurzíva';
        textToInsert = `<em>${inner}</em>`;
        selectStartOffset = 4;
        selectEndOffset = 4 + inner.length;
        break;
      }
      case 'u': {
        const inner = selected || 'podtržený text';
        textToInsert = `<u>${inner}</u>`;
        selectStartOffset = 3;
        selectEndOffset = 3 + inner.length;
        break;
      }
      case 'ul': {
        if (selected.trim()) {
          const items = selected
            .split(/\r?\n/)
            .map(line => line.trim())
            .filter(Boolean)
            .map(line => `  <li>${line}</li>`)
            .join('\n');
          textToInsert = `<ul>\n${items}\n</ul>\n`;
        } else {
          textToInsert = `<ul>\n  <li>Položka 1</li>\n  <li>Položka 2</li>\n</ul>\n`;
          selectStartOffset = 11;
          selectEndOffset = 20;
        }
        break;
      }
      case 'a': {
        const url = window.prompt('Zadejte URL adresu odkazu:', 'https://');
        if (!url) return;
        const safeUrl = sanitizeSafeUrl(url.trim());
        if (!safeUrl) {
          toast.error('Neplatná URL adresa odkazu (povoleno je pouze http://, https:// nebo relativní cesta /...).');
          return;
        }
        const escapedUrl = safeUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
        const inner = selected || 'text odkazu';
        const prefix = `<a href="${escapedUrl}" target="_blank" rel="noopener noreferrer">`;
        textToInsert = `${prefix}${inner}</a>`;
        selectStartOffset = prefix.length;
        selectEndOffset = prefix.length + inner.length;
        break;
      }
      case 'tip': {
        const inner = selected || 'Text tipu nebo důležité poznámky...';
        const prefix = `<div class="tip-box">\n  <strong>💡 Tip:</strong> `;
        const suffix = `\n</div>\n`;
        textToInsert = `${prefix}${inner}${suffix}`;
        selectStartOffset = prefix.length;
        selectEndOffset = prefix.length + inner.length;
        break;
      }
    }

    const nextValue = current.slice(0, start) + textToInsert + current.slice(end);
    onUpdate(nextValue);

    requestAnimationFrame(() => {
      if (textarea) {
        textarea.focus();
        const cursorStart = selectStartOffset !== undefined ? start + selectStartOffset : start + textToInsert.length;
        const cursorEnd = selectEndOffset !== undefined ? start + selectEndOffset : cursorStart;
        textarea.setSelectionRange(cursorStart, cursorEnd);
      }
    });
  };

  const handleTheoryImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, targetStepIdx?: number) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const validExts = ['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif'];
    if (!validExts.includes(ext)) {
      toast.error('Nahrajte prosím obrázek (PNG, JPG, WebP, SVG nebo GIF).');
      e.target.value = '';
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      toast.error('Obrázek je příliš velký (maximum 15 MB).');
      e.target.value = '';
      return;
    }

    setIsUploadingTheoryImage(true);
    try {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
      const baseRaw = file.name.replace(/\.[^.]+$/, '');
      const baseSlug = baseRaw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'obrazek';
      const cleanAlt = baseRaw.replace(/[_-]+/g, ' ').trim() || 'Ilustrační obrázek';
      const relativePath = `assets/uploads/${baseSlug}_${stamp}.${ext === 'svg' ? 'svg' : 'jpg'}`;

      // Prepare compressed Data URL or sanitized SVG Data URL
      let resolvedImageDataUrl = '';
      if (ext === 'svg' || file.type === 'image/svg+xml') {
        const rawSvg = await file.text();
        const clean = sanitizeSvg(rawSvg);
        resolvedImageDataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(clean)}`;
      } else {
        const rawDataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(new Error('Chyba při čtení obrázku.'));
          reader.readAsDataURL(file);
        });

        resolvedImageDataUrl = await new Promise<string>((resolve) => {
          const img = new Image();
          img.onload = () => {
            try {
              const canvas = document.createElement('canvas');
              let w = img.naturalWidth || img.width;
              let h = img.naturalHeight || img.height;
              const maxDim = 960;
              if (w > maxDim || h > maxDim) {
                if (w > h) {
                  h = Math.round((h * maxDim) / w);
                  w = maxDim;
                } else {
                  w = Math.round((w * maxDim) / h);
                  h = maxDim;
                }
              }
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                resolve(rawDataUrl);
                return;
              }
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, w, h);
              ctx.drawImage(img, 0, 0, w, h);
              resolve(canvas.toDataURL('image/jpeg', 0.82));
            } catch {
              resolve(rawDataUrl);
            }
          };
          img.onerror = () => resolve(rawDataUrl);
          img.src = rawDataUrl;
        });
      }

      // Try uploading to Firebase Storage (namespaced under learningSheets/{userId}/{fileId}) with fast fallback to Data URL
      let finalUrl = resolvedImageDataUrl;
      if (effectiveUserId) {
        try {
          const sRef = storageRef(storage, `learningSheets/${effectiveUserId}/${baseSlug}_${stamp}.${ext}`);
          await uploadBytes(sRef, file, {
            contentType: file.type || 'image/jpeg',
            customMetadata: { ownerId: effectiveUserId }
          });
          finalUrl = await getDownloadURL(sRef);
        } catch {
          finalUrl = resolvedImageDataUrl;
        }
      }

      const figureSnippet = `\n<figure class="article-img-figure align-center">\n  <img src="${relativePath}" alt="${cleanAlt}" />\n</figure>\n`;

      setEditingStudySubtopic(prev => {
        const prevSample = prev?.sampleProblem || { problem: '', correctAnswer: '', options: ['', '', '', ''], explanation: '' };
        const prevImages = prevSample.theoryImages || {};
        const nextSample = {
          ...prevSample,
          theoryImages: {
            ...prevImages,
            [relativePath]: finalUrl
          }
        };

        if (targetStepIdx !== undefined) {
          const steps = [...(prev?.studySteps || [])];
          const step = steps[targetStepIdx];
          if (step) {
            const currentStepText = step.content || '';
            const stepEl = stepContentTextareaRefs.current[targetStepIdx];
            const start = stepEl ? (stepEl.selectionStart ?? currentStepText.length) : currentStepText.length;
            const end = stepEl ? (stepEl.selectionEnd ?? currentStepText.length) : currentStepText.length;
            steps[targetStepIdx] = {
              ...step,
              content: currentStepText.slice(0, start) + figureSnippet + currentStepText.slice(end)
            };
          }
          return {
            ...prev,
            studySteps: steps,
            sampleProblem: nextSample
          };
        }

        const currentTheory = prev?.studyTheory || '';
        const textarea = studyTheoryTextareaRef.current;
        const start = textarea ? (textarea.selectionStart ?? currentTheory.length) : currentTheory.length;
        const end = textarea ? (textarea.selectionEnd ?? currentTheory.length) : currentTheory.length;
        const nextTheory = currentTheory.slice(0, start) + figureSnippet + currentTheory.slice(end);

        return {
          ...prev,
          studyTheory: nextTheory,
          sampleProblem: nextSample
        };
      });

      toast.success('Obrázek byl vložen do textu.');
    } catch (err: any) {
      toast.error('Nepodařilo se vložit obrázek: ' + (err.message || ''));
    } finally {
      setIsUploadingTheoryImage(false);
      e.target.value = '';
    }
  };

  const renderHtmlFormattingBar = (
    onTagClick: (tag: HtmlTagType) => void,
    imageUploadOptions?: { onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void }
  ) => (
    <div className="bg-[#F8FAFC] border-b border-gray-200 p-2 flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => onTagClick('h2')}
        className="px-2.5 py-1 bg-white hover:bg-gray-100 border border-gray-200 rounded-lg text-xs font-bold text-gray-800 shadow-2xs cursor-pointer transition-colors"
        title="Vložit nadpis H2"
      >
        H2
      </button>
      <button
        type="button"
        onClick={() => onTagClick('h3')}
        className="px-2.5 py-1 bg-white hover:bg-gray-100 border border-gray-200 rounded-lg text-xs font-bold text-gray-800 shadow-2xs cursor-pointer transition-colors"
        title="Vložit podnadpis H3"
      >
        H3
      </button>
      <button
        type="button"
        onClick={() => onTagClick('p')}
        className="px-2.5 py-1 bg-white hover:bg-gray-100 border border-gray-200 rounded-lg text-xs font-bold text-gray-800 shadow-2xs cursor-pointer transition-colors"
        title="Vložit odstavec <p>"
      >
        Odstavec
      </button>
      <button
        type="button"
        onClick={() => onTagClick('b')}
        className="px-2.5 py-1 bg-white hover:bg-gray-100 border border-gray-200 rounded-lg text-xs font-black text-gray-900 shadow-2xs cursor-pointer transition-colors"
        title="Tučný text <strong>"
      >
        B
      </button>
      <button
        type="button"
        onClick={() => onTagClick('i')}
        className="px-2.5 py-1 bg-white hover:bg-gray-100 border border-gray-200 rounded-lg text-xs italic font-serif font-bold text-gray-800 shadow-2xs cursor-pointer transition-colors"
        title="Kurzíva <em>"
      >
        I
      </button>
      <button
        type="button"
        onClick={() => onTagClick('u')}
        className="px-2.5 py-1 bg-white hover:bg-gray-100 border border-gray-200 rounded-lg text-xs underline font-bold text-gray-800 shadow-2xs cursor-pointer transition-colors"
        title="Podtržený text <u>"
      >
        U
      </button>
      <button
        type="button"
        onClick={() => onTagClick('ul')}
        className="px-2.5 py-1 bg-white hover:bg-gray-100 border border-gray-200 rounded-lg text-xs font-bold text-gray-800 shadow-2xs cursor-pointer transition-colors"
        title="Vložit odrážkový seznam <ul>"
      >
        Seznam
      </button>
      <button
        type="button"
        onClick={() => onTagClick('a')}
        className="px-2.5 py-1 bg-white hover:bg-gray-100 border border-gray-200 rounded-lg text-xs font-bold text-gray-800 shadow-2xs cursor-pointer transition-colors"
        title="Vložit odkaz <a>"
      >
        Odkaz
      </button>
      <button
        type="button"
        onClick={() => onTagClick('tip')}
        className="px-2.5 py-1 bg-white hover:bg-gray-100 border border-gray-200 rounded-lg text-xs font-bold text-gray-800 shadow-2xs cursor-pointer transition-colors"
        title="Vložit zvýrazněný Tip Box"
      >
        Tip Box
      </button>

      {imageUploadOptions && (
        <label className={`px-3 py-1 bg-[#EFF6FF] hover:bg-blue-100/80 border border-blue-200 rounded-lg text-xs font-bold text-[#1D4ED8] flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors ${isUploadingTheoryImage ? 'opacity-60 pointer-events-none' : ''}`}>
          {isUploadingTheoryImage ? (
            <Loader2 size={13} className="animate-spin text-[#1D4ED8]" />
          ) : (
            <ImageIcon size={13} className="text-[#1D4ED8]" />
          )}
          <span>{isUploadingTheoryImage ? 'Vkládám obrázek...' : 'Vložit obrázek do textu'}</span>
          <input
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.svg,.gif,image/*"
            className="hidden"
            onChange={imageUploadOptions.onUpload}
            disabled={isUploadingTheoryImage}
          />
        </label>
      )}
    </div>
  );

  const handleOpenStudyContent = (sub: PracticeSubtopic) => {
    setStudyDropFile(null);
    setStudyFileCleared(false);
    setEditingStudySubtopic({
      ...sub,
      studySteps: sub.studySteps?.length
        ? sub.studySteps.map(cleanStudyStep)
        : [{ title: 'Krok 1', content: '' }],
      sampleProblem: sub.sampleProblem || { problem: '', correctAnswer: '', options: ['', '', '', ''], explanation: '' }
    });
    setIsStudyContentModalOpen(true);
  };

  /** Sleduje stav zpracování nahraného studijního materiálu na pozadí přes onSnapshot + fallback polling. */
  const watchSubtopicMaterialProcessing = (subtopicId: string, materialId: string) => {
    if (studyListenersRef.current[subtopicId]) {
      studyListenersRef.current[subtopicId]();
      delete studyListenersRef.current[subtopicId];
    }

    let settled = false;
    let unsubSnapshot: (() => void) | null = null;
    let pollTimer: number | null = null;

    const cleanup = () => {
      if (unsubSnapshot) {
        unsubSnapshot();
        unsubSnapshot = null;
      }
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
      delete studyListenersRef.current[subtopicId];
    };

    const handleStatusUpdate = (status: string, errorMessage?: string | null) => {
      if (settled) return;
      if (status === 'ready') {
        settled = true;
        cleanup();
        setStudyUploadStatusBySubtopic(prev => {
          const next = { ...prev };
          delete next[subtopicId];
          return next;
        });
        toast.success('Studijní materiál byl zpracován a je připraven!');
        loadData();
      } else if (status === 'error') {
        settled = true;
        cleanup();
        const errMsg = errorMessage || 'Nepodařilo se zpracovat materiál.';
        setStudyUploadStatusBySubtopic(prev => ({
          ...prev,
          [subtopicId]: { status: 'error', materialId, message: errMsg }
        }));
        toast.error('Chyba při přípravě materiálu: ' + errMsg);
      }
    };

    try {
      unsubSnapshot = onSnapshot(
        doc(db, LEARNING_SHEETS_COLLECTION, materialId),
        (snap) => {
          if (!snap.exists()) return;
          const d = snap.data();
          if (d?.status) {
            handleStatusUpdate(d.status, d.errorMessage);
          }
        },
        () => {
          // Při výpadku listeneru zajistí dokončení polling interval níže
        }
      );
    } catch {
      // Fallback polling níže
    }

    pollTimer = window.setInterval(async () => {
      try {
        const res = await fetchMaterialStatus(materialId);
        if (res?.status) {
          handleStatusUpdate(res.status, res.errorMessage);
        }
      } catch {
        // Ignorujeme dočasné síťové chyby při dotazování
      }
    }, 3000);

    studyListenersRef.current[subtopicId] = cleanup;
  };

  const handleSaveStudyContent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudySubtopic?.id) return;

    const subSnapshot = editingStudySubtopic;
    const subId = subSnapshot.id!;
    const pendingDropFile = studyDropFile;
    const clearedFile = studyFileCleared;
    const nextPairedMaterialId =
      typeof subSnapshot.pairedMaterialId === 'string' && subSnapshot.pairedMaterialId.trim()
        ? subSnapshot.pairedMaterialId.trim()
        : null;

    const cleanSteps: StudyStep[] = (subSnapshot.studySteps || [])
      .filter(s => s.title?.trim() || s.content?.trim() || s.imageUrl || s.svgContent || s.fileUrl || s.pdfUrl || s.materialId)
      .map(cleanStudyStep);

    // Pokud uživatel nahrál nový soubor (PDF/SVG/obrázek), zavřeme okno ihned a zobrazíme točící se kolečko
    if (pendingDropFile) {
      setIsStudyContentModalOpen(false);
      setEditingStudySubtopic(null);
      setStudyDropFile(null);
      setStudyFileCleared(false);
      setStudyUploadStatusBySubtopic(prev => ({
        ...prev,
        [subId]: { status: 'uploading', message: 'Nahrávám soubor...' }
      }));
      toast.info('Nahrávám studijní materiál a připravuji jej na pozadí...');

      try {
        let effectiveFileData = pendingDropFile.fileData;
        if (!effectiveFileData && pendingDropFile.svgString) {
          effectiveFileData = svgStringToDataUrl(pendingDropFile.svgString);
        }
        const effectiveFileType = pendingDropFile.fileType || 'image/svg+xml';
        const isPdf = effectiveFileType === 'application/pdf';
        const isSvg = effectiveFileType === 'image/svg+xml';
        const topicObj = topics.find(t => t.id === subSnapshot.topicId);

        const uploadRes = await uploadMaterial({
          title: `${subSnapshot.title || 'Studium'} — Studijní list`,
          subject: subSnapshot.subjectId || activeSubject,
          topic: topicObj?.title || 'Studium',
          fileData: effectiveFileData,
          fileType: effectiveFileType,
          originalName: pendingDropFile.fileName || (isSvg ? 'material.svg' : 'material.pdf'),
          thumbnailDataUrl: pendingDropFile.thumbnailDataUrl || pendingDropFile.thumbnail || undefined,
          hiddenFromLibrary: true
        });

        const resolvedFileUrl = uploadRes.fileUrl || `/api/materials/${uploadRes.materialId}/file`;
        const resolvedPdfUrl = isPdf ? (uploadRes.pdfUrl || resolvedFileUrl) : null;
        const resolvedSvgUrl = isSvg ? (uploadRes.svgUrl || resolvedFileUrl) : null;
        const inlineSvgCandidate =
          isSvg && pendingDropFile.svgString && pendingDropFile.svgString.length <= 50000
            ? pendingDropFile.svgString
            : null;

        if (nextPairedMaterialId) {
          await clearDuplicatePairedMaterial(subId, nextPairedMaterialId, effectiveUserId);
        }

        await saveSubtopic({
          id: subId,
          hasStudyMaterial: true,
          materialId: uploadRes.materialId,
          pairedMaterialId: nextPairedMaterialId,
          fileUrl: resolvedFileUrl,
          pdfUrl: resolvedPdfUrl,
          downloadUrl: uploadRes.downloadUrl || `/api/materials/${uploadRes.materialId}/download`,
          thumbnailUrl: uploadRes.thumbnailUrl || `/api/materials/${uploadRes.materialId}/thumbnail`,
          fileType: uploadRes.fileType || effectiveFileType,
          originalName: uploadRes.originalName || pendingDropFile.fileName,
          svgUrl: resolvedSvgUrl,
          svgContent: inlineSvgCandidate,
          studyTheory: subSnapshot.studyTheory?.trim() || '',
          sampleProblem: subSnapshot.sampleProblem,
          studySteps: cleanSteps
        }, effectiveUserId);

        await loadData();

        if (uploadRes.status === 'processing') {
          setStudyUploadStatusBySubtopic(prev => ({
            ...prev,
            [subId]: {
              status: 'processing',
              materialId: uploadRes.materialId,
              message: 'Připravuji materiál...'
            }
          }));
          watchSubtopicMaterialProcessing(subId, uploadRes.materialId);
        } else {
          setStudyUploadStatusBySubtopic(prev => {
            const next = { ...prev };
            delete next[subId];
            return next;
          });
          toast.success('Studijní materiál byl úspěšně nahrán!');
        }
      } catch (err: any) {
        setStudyUploadStatusBySubtopic(prev => ({
          ...prev,
          [subId]: { status: 'error', message: err.message || 'Nahrávání selhalo' }
        }));
        toast.error('Chyba při nahrávání studijního materiálu: ' + (err.message || ''));
      }
      return;
    }

    setIsSavingStudyContent(true);
    try {
      if (nextPairedMaterialId) {
        await clearDuplicatePairedMaterial(subId, nextPairedMaterialId, effectiveUserId);
      }

      await saveSubtopic({
        id: subId,
        hasStudyMaterial: true,
        pairedMaterialId: nextPairedMaterialId,
        ...(clearedFile
          ? {
              materialId: null,
              fileUrl: null,
              pdfUrl: null,
              downloadUrl: null,
              thumbnailUrl: null,
              fileType: null,
              originalName: null,
              svgUrl: null,
              svgContent: null
            }
          : {
              materialId: subSnapshot.materialId || null,
              fileUrl: subSnapshot.fileUrl || null,
              pdfUrl: subSnapshot.pdfUrl || null,
              downloadUrl: subSnapshot.downloadUrl || null,
              thumbnailUrl: subSnapshot.thumbnailUrl || null,
              fileType: subSnapshot.fileType || null,
              originalName: subSnapshot.originalName || null,
              svgUrl: subSnapshot.svgUrl || null,
              svgContent: subSnapshot.svgContent || null
            }),
        studyTheory: subSnapshot.studyTheory?.trim() || '',
        sampleProblem: subSnapshot.sampleProblem,
        studySteps: cleanSteps
      }, effectiveUserId);

      toast.success('Studijní výklad byl úspěšně uložen');
      setIsStudyContentModalOpen(false);
      setEditingStudySubtopic(null);
      setStudyDropFile(null);
      setStudyFileCleared(false);
      await loadData();
    } catch (err: any) {
      toast.error('Chyba při ukládání: ' + err.message);
    } finally {
      setIsSavingStudyContent(false);
    }
  };

  // --- PRACTICE CONFIG ACTIONS ("Upravit Procvičování") ---
  const handleOpenPracticeConfig = (sub: PracticeSubtopic) => {
    setConfiguringSubtopic(sub);
    setPracticeConfigForm({
      easyCount: sub.practiceConfig?.easyCount ?? 0,
      mediumCount: sub.practiceConfig?.mediumCount ?? 0,
      hardCount: sub.practiceConfig?.hardCount ?? 0
    });
    setIsPracticeConfigModalOpen(true);
  };

  const handleSavePracticeConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configuringSubtopic?.id) return;

    const easy = Math.max(0, Math.floor(Number(practiceConfigForm.easyCount) || 0));
    const med = Math.max(0, Math.floor(Number(practiceConfigForm.mediumCount) || 0));
    const hard = Math.max(0, Math.floor(Number(practiceConfigForm.hardCount) || 0));
    const total = easy + med + hard;

    try {
      const configToSave = total > 0 ? {
        easyCount: easy,
        mediumCount: med,
        hardCount: hard,
        totalCount: total
      } : null;

      await saveSubtopic({
        id: configuringSubtopic.id,
        practiceConfig: configToSave as any
      }, effectiveUserId);

      toast.success(total > 0
        ? `Konfigurace procvičování uložena (celkem ${total} otázek pro žáka)`
        : 'Nastaveno procvičování všech dostupných otázek'
      );
      setIsPracticeConfigModalOpen(false);
      setConfiguringSubtopic(null);
      await loadData();
    } catch (err: any) {
      toast.error('Chyba při ukládání konfigurace: ' + err.message);
    }
  };

  const handleResetPracticeConfig = async () => {
    if (!configuringSubtopic?.id) return;
    try {
      await saveSubtopic({
        id: configuringSubtopic.id,
        practiceConfig: null as any
      }, effectiveUserId);
      toast.success('Konfigurace byla resetována. Žáci budou procvičovat všechny dostupné otázky.');
      setIsPracticeConfigModalOpen(false);
      setConfiguringSubtopic(null);
      await loadData();
    } catch (err: any) {
      toast.error('Chyba při resetování konfigurace: ' + err.message);
    }
  };

  // --- PRACTICE EXCEL EXPORT HANDLERS ---
  const toggleSubtopicExportSelect = (subId: string) => {
    setSelectedExportSubtopicIds(prev => {
      const next = new Set(prev);
      if (next.has(subId)) next.delete(subId);
      else next.add(subId);
      return next;
    });
  };

  const toggleTopicExportSelect = (topicSubtopics: PracticeSubtopic[]) => {
    if (topicSubtopics.length === 0) return;
    const ids = topicSubtopics.map(s => s.id);
    setSelectedExportSubtopicIds(prev => {
      const allSelected = ids.every(id => prev.has(id));
      const next = new Set(prev);
      if (allSelected) {
        ids.forEach(id => next.delete(id));
      } else {
        ids.forEach(id => next.add(id));
      }
      return next;
    });
  };

  const clearExportSelection = () => {
    setSelectedExportSubtopicIds(new Set());
  };

  const handleExportPractice = async (mode: 'selected' | 'all') => {
    const selectedIds = mode === 'selected' ? Array.from(selectedExportSubtopicIds) : null;
    if (mode === 'selected' && (!selectedIds || selectedIds.length === 0)) {
      toast.error('Nejprve označte alespoň jedno procvičování.');
      return;
    }

    setIsExportingPractice(true);
    try {
      const res = await exportPracticeQuestionsToExcel({
        subject: activeSubject,
        topics,
        subtopics,
        questionsMap,
        selectedSubtopicIds: selectedIds
      });
      toast.success(
        `Export dokončen: ${res.questionCount} otázek z ${res.subtopicCount} podtémat (${res.fileName}).`
      );
    } catch (err: any) {
      toast.error(err?.message || 'Nepodařilo se exportovat procvičování.');
    } finally {
      setIsExportingPractice(false);
    }
  };

  const addStep = () => {
    const current = editingStudySubtopic?.studySteps || [];
    setEditingStudySubtopic(prev => ({
      ...prev,
      studySteps: [
        ...current,
        {
          title: `Krok ${current.length + 1}`,
          content: '',
          testQuestion: '',
          testOptions: ['', '', '', ''],
          correctAnswer: '',
          tutorTip: '',
          imageUrl: '',
          svgContent: ''
        }
      ]
    }));
  };

  const removeStep = (idx: number) => {
    setEditingStudySubtopic(prev => ({
      ...prev,
      studySteps: (prev?.studySteps || []).filter((_, i) => i !== idx)
    }));
  };

  const updateStep = (idx: number, field: keyof StudyStep, value: any) => {
    setEditingStudySubtopic(prev => {
      const updated = [...(prev?.studySteps || [])];
      updated[idx] = {
        ...updated[idx],
        [field]: value
      };
      return {
        ...prev,
        studySteps: updated
      };
    });
  };

  const updateStepOption = (stepIdx: number, optIdx: number, value: string) => {
    setEditingStudySubtopic(prev => {
      const updated = [...(prev?.studySteps || [])];
      const step = { ...updated[stepIdx] };
      const currentOpts = [...(step.testOptions || ['', '', '', ''])];
      while (currentOpts.length < 4) {
        currentOpts.push('');
      }
      currentOpts[optIdx] = value;
      step.testOptions = currentOpts;
      updated[stepIdx] = step;
      return {
        ...prev,
        studySteps: updated
      };
    });
  };

  const handleDeleteSubtopic = (subId: string, title: string) => {
    setDeleteConfirm({
      isOpen: true,
      type: 'subtopic',
      id: subId,
      title: title,
      details: 'Bude smazána látka studia i všechny obsažené otázky k procvičování.'
    });
  };

  // --- QUESTION ACTIONS ---
  const handleOpenNewQuestion = (sub: PracticeSubtopic) => {
    setQuestionParentSubtopic(sub);
    setEditingQuestion({
      type: 'choice',
      question: '',
      options: ['', '', '', ''],
      correctAnswer: '',
      hint: '',
      explanation: '',
      difficulty: 'Střední',
      caseSensitive: false,
      subtopicId: sub.id,
      topicId: sub.topicId,
      subjectId: sub.subjectId
    });
    setIsQuestionModalOpen(true);
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQuestion?.question?.trim()) {
      toast.error('Vyplňte zadání otázky.');
      return;
    }

    if (editingQuestion.type === 'choice') {
      const opts = (editingQuestion.options || []).map(o => o.trim()).filter(Boolean);
      if (opts.length < 2) {
        toast.error('Vyplňte možnosti odpovědí.');
        return;
      }
      if (!editingQuestion.correctAnswer?.trim()) {
        toast.error('Vyberte správnou odpověď z možností.');
        return;
      }
    } else if (editingQuestion.type === 'open') {
      if (!editingQuestion?.correctAnswer?.trim()) {
        toast.error('Vyplňte správnou odpověď.');
        return;
      }
    } else if (editingQuestion.type === 'self_check') {
      if (!editingQuestion.solutionImageUrl?.trim() && !editingQuestion.solutionSvgContent?.trim() && !editingQuestion.explanation?.trim()) {
        toast.error('Zadejte alespoň vzorový obrázek řešení nebo postup řešení.');
        return;
      }
    }

    try {
      await saveQuestion({
        ...editingQuestion,
        difficulty: editingQuestion.difficulty || 'Střední',
        subtopicId: questionParentSubtopic?.id || editingQuestion.subtopicId,
        topicId: questionParentSubtopic?.topicId || editingQuestion.topicId,
        subjectId: activeSubject,
        caseSensitive: Boolean(editingQuestion.caseSensitive)
      }, effectiveUserId);

      toast.success(editingQuestion.id ? 'Otázka upravena' : 'Otázka vytvořena');
      setIsQuestionModalOpen(false);
      setEditingQuestion(null);
      await loadData();
    } catch (err: any) {
      toast.error('Chyba při ukládání: ' + err.message);
    }
  };

  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [conversionMsg, setConversionMsg] = useState('');

  const handleQuestionImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase();
    const validExts = ['png', 'jpg', 'jpeg', 'webp', 'svg', 'pdf'];
    if (!ext || !validExts.includes(ext)) {
      toast.error('Nahrajte prosím obrázek (PNG, JPG, WebP, SVG) nebo PDF.');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      toast.error('Soubor je příliš velký (maximum 15 MB).');
      return;
    }

    setIsUploadingImage(true);
    setConversionMsg('Převádím soubor na vektorové SVG...');
    try {
      const res = await convertFileToSvg(file, (msg) => setConversionMsg(msg));
      setEditingQuestion(prev => ({
        ...prev,
        svgContent: ext === 'svg' ? res.svgString : '',
        imageUrl: ext !== 'svg' ? (res.thumbnailDataUrl || '') : ''
      }));
      toast.success(
        ext === 'svg'
          ? 'SVG soubor úspěšně načten a přiřazen k otázce!'
          : ext === 'pdf'
            ? 'PDF úspěšně převedeno a vloženo k otázce!'
            : 'Obrázek byl úspěšně optimalizován a vložen k otázce!'
      );
    } catch (err: any) {
      console.error('Error processing question image/svg:', err);
      toast.error('Nepodařilo se zpracovat soubor: ' + (err.message || ''));
    } finally {
      setIsUploadingImage(false);
      setConversionMsg('');
      e.target.value = '';
    }
  };

  const [isUploadingSolutionImage, setIsUploadingSolutionImage] = useState(false);
  const [solutionConversionMsg, setSolutionConversionMsg] = useState('');

  const handleQuestionSolutionFileDrop = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase();
    const validExts = ['svg', 'pdf', 'png', 'jpg', 'jpeg', 'webp'];
    if (!ext || !validExts.includes(ext)) {
      toast.error('Podporovány jsou soubory SVG, PDF, PNG, JPG a WebP.');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      toast.error('Soubor je příliš velký (maximum 15 MB).');
      return;
    }

    setIsUploadingSolutionImage(true);
    setSolutionConversionMsg('Převádím soubor vzorového řešení...');
    try {
      const res = await convertFileToSvg(file, (msg) => setSolutionConversionMsg(msg));
      setEditingQuestion(prev => ({
        ...prev,
        solutionSvgContent: ext === 'svg' ? res.svgString : '',
        solutionImageUrl: ext !== 'svg' ? (res.thumbnailDataUrl || '') : ''
      }));
      toast.success('Vzorové řešení úspěšně načteno a přiřazeno k otázce!');
    } catch (err: any) {
      console.error('Error processing solution image/svg:', err);
      toast.error('Nepodařilo se zpracovat vzorové řešení: ' + (err.message || ''));
    } finally {
      setIsUploadingSolutionImage(false);
      setSolutionConversionMsg('');
      e.target.value = '';
    }
  };

  const [uploadingStepIdx, setUploadingStepIdx] = useState<number | null>(null);
  const [stepConversionMsg, setStepConversionMsg] = useState('');

  const waitForMaterialReady = (materialId: string) =>
    new Promise<void>((resolve, reject) => {
      let settled = false;
      let unsub: (() => void) | null = null;
      let pollId: number | null = null;
      let timeoutId: number | null = null;

      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        if (unsub) unsub();
        if (pollId !== null) window.clearInterval(pollId);
        if (timeoutId !== null) window.clearTimeout(timeoutId);
        if (err) reject(err);
        else resolve();
      };

      const check = (status?: string, errMsg?: string | null) => {
        if (status === 'ready') finish();
        else if (status === 'error') finish(new Error(errMsg || 'Zpracování souboru selhalo.'));
      };

      try {
        unsub = onSnapshot(doc(db, LEARNING_SHEETS_COLLECTION, materialId), (snap) => {
          if (snap.exists()) {
            const d = snap.data();
            check(d?.status, d?.errorMessage);
          }
        });
      } catch {
        // Fallback polling níže
      }

      pollId = window.setInterval(async () => {
        try {
          const res = await fetchMaterialStatus(materialId);
          check(res?.status, res?.errorMessage);
        } catch {
          // Pokračujeme v dalším intervalu
        }
      }, 2000);

      timeoutId = window.setTimeout(() => {
        finish(); // Povolit uložení kroku po limitu, backend doběhne
      }, 120000);
    });

  const handleStepImageUpload = async (stepIdx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase();
    const validExts = ['png', 'jpg', 'jpeg', 'webp', 'svg', 'pdf'];
    if (!ext || !validExts.includes(ext)) {
      toast.error('Nahrajte prosím obrázek (PNG, JPG, WebP, SVG) nebo PDF.');
      return;
    }

    if (file.size > 40 * 1024 * 1024) {
      toast.error('Soubor je příliš velký (maximum 40 MB).');
      return;
    }

    const topicObj = topics.find(t => t.id === editingStudySubtopic?.topicId);

    setUploadingStepIdx(stepIdx);
    setStepConversionMsg('Převádím soubor na SVG...');
    try {
      const converted = await convertFileToSvg(file, (msg) => setStepConversionMsg(msg));

      if (converted.svgString && converted.svgString.length <= 140000) {
        setEditingStudySubtopic(prev => {
          const updated = [...(prev?.studySteps || [])];
          updated[stepIdx] = {
            ...updated[stepIdx],
            svgContent: converted.svgString,
            imageUrl: '',
            materialId: undefined,
            fileUrl: undefined,
            pdfUrl: undefined,
            fileType: undefined,
            originalName: file.name
          };
          return {
            ...prev,
            studySteps: updated
          };
        });
        toast.success(
          ext === 'svg'
            ? 'SVG soubor úspěšně načten a vložen ke kroku!'
            : ext === 'pdf'
              ? 'PDF úspěšně převedeno na čisté SVG a vloženo ke kroku!'
              : 'Obrázek byl úspěšně převeden na SVG a vložen ke kroku!'
        );
      } else {
        setStepConversionMsg('Nahrávám a připravuji převedené SVG pro krok...');
        const svgDataUrl = svgStringToDataUrl(converted.svgString);
        const uploadRes = await uploadMaterial({
          title: `${editingStudySubtopic?.title || 'Studium'} — Krok ${stepIdx + 1}`,
          subject: editingStudySubtopic?.subjectId || activeSubject,
          topic: topicObj?.title || 'Studium',
          fileData: svgDataUrl,
          fileType: 'image/svg+xml',
          originalName: file.name,
          thumbnailDataUrl: converted.thumbnailDataUrl || undefined,
          hiddenFromLibrary: true
        });

        if (uploadRes.status === 'processing') {
          await waitForMaterialReady(uploadRes.materialId);
        }

        const resolvedFileUrl = uploadRes.fileUrl || `/api/materials/${uploadRes.materialId}/file`;
        setEditingStudySubtopic(prev => {
          const updated = [...(prev?.studySteps || [])];
          updated[stepIdx] = {
            ...updated[stepIdx],
            materialId: uploadRes.materialId,
            fileUrl: resolvedFileUrl,
            pdfUrl: undefined,
            fileType: 'image/svg+xml',
            originalName: file.name,
            imageUrl: '',
            svgContent: ''
          };
          return {
            ...prev,
            studySteps: updated
          };
        });
        toast.success('Soubor byl převeden na SVG a připraven ke kroku!');
      }
    } catch (err: any) {
      console.error('Error processing step image/svg:', err);
      toast.error('Nepodařilo se zpracovat soubor: ' + (err.message || ''));
    } finally {
      setUploadingStepIdx(null);
      setStepConversionMsg('');
      e.target.value = '';
    }
  };

  const handleRemoveStepImage = (stepIdx: number) => {
    setEditingStudySubtopic(prev => {
      const updated = [...(prev?.studySteps || [])];
      updated[stepIdx] = {
        ...updated[stepIdx],
        svgContent: '',
        imageUrl: '',
        materialId: undefined,
        fileUrl: undefined,
        pdfUrl: undefined,
        fileType: undefined,
        originalName: undefined
      };
      return {
        ...prev,
        studySteps: updated
      };
    });
  };

  const handleStepImageUrlChange = (stepIdx: number, url: string) => {
    setEditingStudySubtopic(prev => {
      const updated = [...(prev?.studySteps || [])];
      updated[stepIdx] = {
        ...updated[stepIdx],
        imageUrl: url,
        svgContent: ''
      };
      return {
        ...prev,
        studySteps: updated
      };
    });
  };

  const handleDeleteQuestion = (questionId: string, questionText?: string) => {
    setDeleteConfirm({
      isOpen: true,
      type: 'question',
      id: questionId,
      title: questionText || 'Vybraná otázka',
      details: 'Otázka bude trvale odstraněna z procvičování.'
    });
  };

  const toggleSelectQuestion = (
    subtopicId: string,
    questionId: string,
    qIdx: number,
    allQuestions: PracticeQuestion[],
    shiftKey?: boolean
  ) => {
    setSelectedQuestionsBySubtopic(prev => {
      const current = prev[subtopicId] || [];
      const currentSet = new Set(current);
      const isCurrentlySelected = currentSet.has(questionId);
      const shouldSelect = !isCurrentlySelected;

      const lastIdx = lastSelectedIdxBySubtopic.current[subtopicId];
      if (shiftKey && typeof lastIdx === 'number' && lastIdx >= 0 && lastIdx < allQuestions.length) {
        const start = Math.min(lastIdx, qIdx);
        const end = Math.max(lastIdx, qIdx);
        for (let i = start; i <= end; i++) {
          const id = allQuestions[i]?.id;
          if (!id) continue;
          if (shouldSelect) {
            currentSet.add(id);
          } else {
            currentSet.delete(id);
          }
        }
      } else {
        if (shouldSelect) {
          currentSet.add(questionId);
        } else {
          currentSet.delete(questionId);
        }
      }

      lastSelectedIdxBySubtopic.current[subtopicId] = qIdx;
      return {
        ...prev,
        [subtopicId]: Array.from(currentSet)
      };
    });
  };

  const toggleSelectAllInSubtopic = (subtopicId: string, allQuestions: PracticeQuestion[]) => {
    setSelectedQuestionsBySubtopic(prev => {
      const current = prev[subtopicId] || [];
      const allIds = allQuestions.map(q => q.id);
      const allSelected = allIds.length > 0 && allIds.every(id => current.includes(id));
      return {
        ...prev,
        [subtopicId]: allSelected ? [] : allIds
      };
    });
  };

  const handleDeleteSelectedQuestions = (subtopic: PracticeSubtopic, allQuestions: PracticeQuestion[]) => {
    const selectedIds = (selectedQuestionsBySubtopic[subtopic.id] || []).filter(id =>
      allQuestions.some(q => q.id === id)
    );
    if (selectedIds.length === 0) return;

    const selectedQuestions = allQuestions.filter(q => selectedIds.includes(q.id));
    const previewItems = selectedQuestions.slice(0, 5).map(q =>
      q.question.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() || 'Otázka bez textu'
    );

    const countLabel =
      selectedIds.length === 1
        ? '1 označená otázka'
        : selectedIds.length < 5
          ? `${selectedIds.length} označené otázky`
          : `${selectedIds.length} označených otázek`;

    setDeleteConfirm({
      isOpen: true,
      type: 'questions-bulk',
      id: subtopic.id,
      ids: selectedIds,
      title: `${countLabel} v podtématu „${subtopic.title}“`,
      details: 'Všechny označené otázky budou trvale odstraněny z procvičování.',
      previewItems
    });
  };

  // --- 1. EXCEL IMPORT PROČVIČOVÁNÍ ---
  const handleDownloadPracticeTemplate = async () => {
    try {
      const { downloadExcelWorkbook } = await import('../../utils/excelWorkbook');
      const headers = [
        'Předmět',
        'Téma',
        'Podtéma',
        'Otázka',
        'Nápověda',
        'Vysvětlení',
        'Typ',
        'Odpověď (volná)',
        'Možnost A',
        'Možnost B',
        'Možnost C',
        'Možnost D',
        'Odpověď (výběr)',
        'Obtížnost',
      ];
      const rows = [
        [
          'Matematika',
          'Ukázkové téma',
          'Ukázkové podtéma',
          'Kolik je 2 + 2?',
          'Sečtěte obě čísla.',
          '2 + 2 = 4.',
          'výběr',
          '',
          '3',
          '4',
          '5',
          '6',
          'B',
          'Lehká',
        ],
      ];
      await downloadExcelWorkbook('ProEdu_Import_Procvicovani.xlsx', [
        { name: 'Procvičování', headers, rows },
      ]);
    } catch (err: any) {
      toast.error('Nepodařilo se vygenerovat šablonu: ' + (err?.message || 'neznámá chyba'));
    }
  };

  const handleDownloadStudyTemplate = async () => {
    try {
      const { downloadExcelWorkbook } = await import('../../utils/excelWorkbook');
      const headers = [
        'Předmět',
        'Téma',
        'Podtéma',
        'Teoretický výklad',
        'Krok',
        'Text kroku',
        'Otázka',
        'Možnost A',
        'Možnost B',
        'Možnost C',
        'Možnost D',
        'Odpověď',
        'Tip',
      ];
      const rows = [
        [
          'Matematika',
          'Ukázkové téma',
          'Ukázkové podtéma',
          'Stručný úvodní výklad k podtématu (volitelný sloupec).',
          1,
          'Ukázkový text prvního kroku výkladu.',
          'Ukázková kontrolní otázka ke kroku 1?',
          'Správná možnost',
          'Nesprávná možnost 1',
          'Nesprávná možnost 2',
          'Nesprávná možnost 3',
          'A',
          'Krátký tip lektora k tomuto kroku.',
        ],
      ];
      await downloadExcelWorkbook('ProEdu_Import_Studovat.xlsx', [
        { name: 'Studovat', headers, rows },
      ]);
    } catch (err: any) {
      toast.error('Nepodařilo se vygenerovat šablonu: ' + (err?.message || 'neznámá chyba'));
    }
  };

  const handlePracticeFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPracticeFile(file);
    setPracticeStats(null);
    try {
      const parsed = await parsePracticeQuestionsExcelFile(file);
      setPracticeParsed(parsed);
      if (parsed.invalidRows.length > 0) {
        toast.warning(`Soubor načten: ${parsed.validRows.length} platných otázek, ${parsed.invalidRows.length} řádků má chybu.`);
      } else {
        toast.success(`Soubor načten: ${parsed.validRows.length} platných otázek k importu.`);
      }
    } catch (err: any) {
      setPracticeParsed(null);
      toast.error('Chyba při čtení Excelu: ' + err.message);
    }
  };

  const handleExecutePracticeImport = async () => {
    if (!practiceParsed || practiceParsed.validRows.length === 0) return;
    setIsImportingPractice(true);
    setPracticeProgressMsg('Zahajuji import...');
    try {
      const stats = await importPracticeQuestionsToFirestore(
        practiceParsed.validRows,
        effectiveUserId,
        (msg) => setPracticeProgressMsg(msg)
      );
      setPracticeStats(stats);
      toast.success(`Import procvičování dokončen! Naimportováno: ${stats.importedQuestions} nových otázek.`);
      await loadData();
    } catch (err: any) {
      toast.error('Chyba během importu: ' + err.message);
    } finally {
      setIsImportingPractice(false);
      setPracticeProgressMsg('');
    }
  };

  // --- 2. EXCEL IMPORT STUDIUM (KROKY) ---
  const handleStudyFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStudyFile(file);
    setStudyStats(null);
    try {
      const parsed = await parseStudyStepsExcelFile(file);
      setStudyParsed(parsed);
      if (parsed.invalidRows.length > 0) {
        toast.warning(`Soubor načten: ${parsed.stepsFound} kroků, ${parsed.theoriesFound} teoretických výkladů, ${parsed.invalidRows.length} řádků má chybu.`);
      } else {
        toast.success(`Soubor načten: ${parsed.stepsFound} kroků a ${parsed.theoriesFound} teoretických výkladů k importu.`);
      }
    } catch (err: any) {
      setStudyParsed(null);
      toast.error('Chyba při čtení Excelu: ' + err.message);
    }
  };

  const handleExecuteStudyImport = async () => {
    if (!studyParsed || studyParsed.validRows.length === 0) return;
    setIsImportingStudy(true);
    setStudyProgressMsg('Zahajuji import...');
    try {
      const stats = await importStudyStepsToFirestore(
        studyParsed.validRows,
        effectiveUserId,
        (msg) => setStudyProgressMsg(msg)
      );
      setStudyStats(stats);
      toast.success(
        `Import studia dokončen! Naimportováno: ${stats.importedSteps} kroků, aktualizováno výkladů: ${stats.theoriesUpdated}.`
      );
      await loadData();
    } catch (err: any) {
      toast.error('Chyba během importu: ' + err.message);
    } finally {
      setIsImportingStudy(false);
      setStudyProgressMsg('');
    }
  };

  // Track last active input/textarea element and cursor selection range for formula insertion
  const lastActiveInputRef = React.useRef<{
    element: HTMLInputElement | HTMLTextAreaElement;
    start: number;
    end: number;
  } | null>(null);

  const handleInputTrack = (e: React.SyntheticEvent<HTMLElement>) => {
    const target = e.target as HTMLInputElement | HTMLTextAreaElement;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      lastActiveInputRef.current = {
        element: target,
        start: target.selectionStart ?? target.value.length,
        end: target.selectionEnd ?? target.value.length
      };
    }
  };

  const insertSnippetAtCursor = (rawSnippet: string) => {
    let targetEl: (HTMLInputElement | HTMLTextAreaElement) | null = null;
    const activeEl = document.activeElement;
    if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
      targetEl = activeEl as HTMLInputElement | HTMLTextAreaElement;
    } else if (lastActiveInputRef.current?.element && document.body.contains(lastActiveInputRef.current.element)) {
      targetEl = lastActiveInputRef.current.element;
    }

    // Fallback: look for the question textarea inside the question dialog
    if (!targetEl) {
      const questionEl = document.querySelector('textarea[data-field="question"]') as HTMLTextAreaElement | null;
      if (questionEl) targetEl = questionEl;
    }

    if (!targetEl) return;

    const start = (targetEl === activeEl)
      ? (targetEl.selectionStart ?? targetEl.value.length)
      : (lastActiveInputRef.current?.start ?? targetEl.value.length);
    const end = (targetEl === activeEl)
      ? (targetEl.selectionEnd ?? targetEl.value.length)
      : (lastActiveInputRef.current?.end ?? targetEl.value.length);

    const currentVal = targetEl.value || '';

    // If the cursor is ALREADY inside an unclosed $...$ or $$...$$ math block, insert without outer $ signs
    const textBefore = currentVal.slice(0, start);
    const cleanEscaped = textBefore.replace(/\\\$/g, '');
    const dollarCount = (cleanEscaped.match(/\$/g) || []).length;
    const isInsideMath = dollarCount % 2 === 1;

    let snippetToInsert = rawSnippet;
    if (isInsideMath) {
      if (snippetToInsert.startsWith('$$') && snippetToInsert.endsWith('$$') && snippetToInsert.length >= 4) {
        snippetToInsert = snippetToInsert.slice(2, -2).trim();
      } else if (snippetToInsert.startsWith('$') && snippetToInsert.endsWith('$') && snippetToInsert.length >= 2) {
        snippetToInsert = snippetToInsert.slice(1, -1);
      }
    }

    const newVal = currentVal.slice(0, start) + snippetToInsert + currentVal.slice(end);

    const proto = targetEl instanceof HTMLTextAreaElement 
      ? window.HTMLTextAreaElement.prototype 
      : window.HTMLInputElement.prototype;
    const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;

    if (nativeSetter) {
      nativeSetter.call(targetEl, newVal);
    } else {
      targetEl.value = newVal;
    }

    targetEl.dispatchEvent(new Event('input', { bubbles: true }));

    targetEl.focus();
    const newCursor = start + snippetToInsert.length;
    try {
      targetEl.setSelectionRange(newCursor, newCursor);
    } catch {
      // ignore
    }

    lastActiveInputRef.current = {
      element: targetEl,
      start: newCursor,
      end: newCursor
    };
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar & Subject Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
        {/* Subject Pills */}
        <div className="flex gap-2">
          {PREDEFINED_SUBJECTS.map((sub) => (
            <button
              key={sub.id}
              onClick={() => setActiveSubject(sub.id as any)}
              className={`px-5 py-2.5 rounded-2xl font-black text-sm transition-all cursor-pointer ${
                activeSubject === sub.id
                  ? 'bg-[#1E1B18] text-white shadow-md'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {sub.title}
            </button>
          ))}
        </div>

        {/* Buttons */}
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              setEditingTopic({ title: '', description: '', shortDescription: '', subjectId: activeSubject, isHidden: true });
              setIsTopicModalOpen(true);
            }}
            className="rounded-xl bg-[#1E1B18] hover:bg-[#332f2b] text-white font-bold h-10 px-4 flex items-center gap-2 cursor-pointer shadow-sm text-xs"
          >
            <Plus size={16} />
            <span>Nové téma</span>
          </Button>

          <Button
            onClick={() => {
              setPracticeFile(null);
              setPracticeParsed(null);
              setPracticeStats(null);
              setIsPracticeModalOpen(true);
            }}
            variant="outline"
            className="rounded-xl border-gray-200 hover:border-black font-bold h-10 px-3.5 flex items-center gap-2 cursor-pointer text-xs bg-white shadow-xs"
          >
            <Upload size={15} className="text-[#B80053]" />
            <span>Importovat procvičování</span>
          </Button>

          <Button
            onClick={() => {
              setStudyFile(null);
              setStudyParsed(null);
              setStudyStats(null);
              setIsStudyModalOpen(true);
            }}
            variant="outline"
            className="rounded-xl border-gray-200 hover:border-black font-bold h-10 px-3.5 flex items-center gap-2 cursor-pointer text-xs bg-white shadow-xs"
          >
            <MaterialYellowIcon size={16} />
            <span>Importovat studium</span>
          </Button>

          {selectedExportSubtopicIds.size === 0 ? (
            <Button
              type="button"
              onClick={() => handleExportPractice('all')}
              disabled={isExportingPractice || subtopics.length === 0}
              variant="outline"
              className="rounded-xl border-gray-200 hover:border-black font-bold h-10 px-3.5 flex items-center gap-2 cursor-pointer text-xs bg-white shadow-xs"
              title={`Exportovat všechna procvičování z předmětu ${activeSubject} (včetně skrytých) do Excelu`}
            >
              {isExportingPractice ? (
                <Loader2 size={15} className="animate-spin text-emerald-700" />
              ) : (
                <Download size={15} className="text-emerald-700" />
              )}
              <span>Exportovat vše</span>
            </Button>
          ) : (
            <div className="flex items-center gap-1.5 flex-wrap">
              <Button
                type="button"
                onClick={() => handleExportPractice('selected')}
                disabled={isExportingPractice}
                className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold h-10 px-3.5 flex items-center gap-2 cursor-pointer text-xs shadow-sm"
              >
                {isExportingPractice ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Download size={15} />
                )}
                <span>Exportovat vybrané ({selectedExportSubtopicIds.size})</span>
              </Button>
              <Button
                type="button"
                onClick={() => handleExportPractice('all')}
                disabled={isExportingPractice}
                variant="outline"
                className="rounded-xl border-gray-200 hover:border-black font-bold h-10 px-3 text-xs bg-white shadow-xs cursor-pointer"
                title="Exportovat všechna procvičování v tomto předmětu"
              >
                Exportovat vše
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={clearExportSelection}
                disabled={isExportingPractice}
                className="rounded-xl h-10 px-2.5 text-xs font-bold text-gray-500 hover:text-black cursor-pointer"
                title="Zrušit výběr pro export"
              >
                Zrušit výběr
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Main Hierarchy List */}
      {loading ? (
        <div className="text-center py-16 bg-white rounded-3xl">
          <div className="w-10 h-10 border-4 border-[#1E1B18] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-gray-500 font-bold text-sm">Načítání témat pro {activeSubject}...</p>
        </div>
      ) : topics.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-3xl border border-dashed border-gray-200 p-8 space-y-4">
          <div className="w-16 h-16 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto text-2xl">
            <BookCyanIcon size={32} />
          </div>
          <h3 className="text-2xl font-display font-black text-gray-800">Žádná témata pro {activeSubject}</h3>
          <p className="text-gray-400 text-sm max-w-md mx-auto">
            Vytvořte své první hlavní téma nebo importujte hotový přehled z Excelu.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Button
              onClick={() => {
                setEditingTopic({ title: '', description: '', shortDescription: '', subjectId: activeSubject, isHidden: true });
                setIsTopicModalOpen(true);
              }}
              className="rounded-xl bg-[#1E1B18] text-white font-bold h-10 px-5 text-xs"
            >
              + Vytvořit první téma
            </Button>
            <Button
              onClick={() => {
                setPracticeFile(null);
                setPracticeParsed(null);
                setPracticeStats(null);
                setIsPracticeModalOpen(true);
              }}
              variant="outline"
              className="rounded-xl font-bold h-10 px-4 text-xs"
            >
              📥 Import procvičování
            </Button>
            <Button
              onClick={() => {
                setStudyFile(null);
                setStudyParsed(null);
                setStudyStats(null);
                setIsStudyModalOpen(true);
              }}
              variant="outline"
              className="rounded-xl font-bold h-10 px-4 text-xs"
            >
              📖 Import studia
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Sticky alert banner for unsaved reorder changes */}
          {hasReorderChanges && (
            <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-md sticky top-4 z-30 animate-in fade-in slide-in-from-top duration-200">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0 text-amber-800">
                  <AlertCircle size={22} />
                </div>
                <div>
                  <p className="font-bold text-sm sm:text-base text-amber-950">
                    Máte neuložené změny v pořadí témat
                  </p>
                  <p className="text-xs text-amber-800">
                    Pořadí se ve studentské sekci projeví až po kliknutí na „Uložit pořadí“.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCancelReorder}
                  disabled={isSavingOrder}
                  className="flex-1 sm:flex-initial rounded-xl border-amber-200 bg-white hover:bg-amber-100/50 text-amber-900 font-bold text-xs h-9 px-4 cursor-pointer"
                >
                  <RotateCcw size={14} className="mr-1.5" /> Zrušit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveOrder}
                  disabled={isSavingOrder}
                  className="flex-1 sm:flex-initial rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs h-9 px-5 shadow-xs cursor-pointer"
                >
                  {isSavingOrder ? (
                    <Loader2 size={14} className="animate-spin mr-1.5" />
                  ) : (
                    <Check size={14} className="mr-1.5" />
                  )}
                  Uložit pořadí
                </Button>
              </div>
            </div>
          )}

          {topics.map((topic, index) => {
            const topicSubtopics = subtopics
              .filter(s => s.topicId === topic.id || s.topicId === topic.title)
              .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
            const isExpanded = !!expandedTopics[topic.id];
            const visibleSubtopicsCount = topicSubtopics.filter(s => !s.isHidden).length;
            const isTopicEffectivelyHidden = Boolean(topic.isHidden || visibleSubtopicsCount === 0);
            const topicSubtopicIds = topicSubtopics.map(s => s.id);
            const selectedInTopicCount = topicSubtopicIds.filter(id => selectedExportSubtopicIds.has(id)).length;
            const allTopicSubtopicsSelected =
              topicSubtopicIds.length > 0 && selectedInTopicCount === topicSubtopicIds.length;
            const someTopicSubtopicsSelected = selectedInTopicCount > 0 && !allTopicSubtopicsSelected;

            return (
              <div 
                key={topic.id}
                onDragOver={(e) => handleDragOver(e, topic.id)}
                onDrop={(e) => handleDrop(e, topic.id)}
                className={`rounded-3xl p-5 sm:p-6 border transition-all ${
                  dragOverTopicId === topic.id
                    ? 'border-amber-500 ring-2 ring-amber-300 bg-amber-50/20'
                    : topic.isHidden
                      ? 'bg-gray-50/70 border-dashed border-gray-300 shadow-2xs'
                      : 'bg-white border-gray-100 shadow-sm'
                } ${draggedTopicId === topic.id ? 'opacity-40' : ''}`}
              >
                {/* Topic Header: Clickable to expand/collapse (except action buttons & drag handle) */}
                <div 
                  onClick={() => toggleTopic(topic.id)}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer select-none group"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {/* Export Topic Checkbox */}
                    <input
                      type="checkbox"
                      aria-label={`Označit všechna podtémata v tématu ${topic.title} pro export`}
                      title={
                        topicSubtopics.length === 0
                          ? 'Toto téma nemá žádná podtémata'
                          : 'Označit / odznačit všechna podtémata pro export'
                      }
                      disabled={topicSubtopics.length === 0}
                      checked={allTopicSubtopicsSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = someTopicSubtopicsSelected;
                      }}
                      onChange={() => toggleTopicExportSelect(topicSubtopics)}
                      onClick={(e) => e.stopPropagation()}
                      className="w-4 h-4 rounded border-gray-300 text-emerald-700 accent-emerald-700 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed shrink-0"
                    />

                    {/* Drag Handle */}
                    <div 
                      draggable={true}
                      onDragStart={(e) => handleDragStart(e, topic.id)}
                      onDragEnd={handleDragEnd}
                      onClick={(e) => e.stopPropagation()}
                      className="w-8 h-8 rounded-lg bg-gray-50 hover:bg-amber-100 text-gray-400 hover:text-amber-900 flex items-center justify-center shrink-0 cursor-grab active:cursor-grabbing transition-colors"
                      title="Přetáhněte pro změnu pořadí"
                    >
                      <GripVertical size={16} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 px-2 py-0.5 rounded-md">
                          Hlavní téma
                        </span>
                        <span className="text-[11px] font-bold text-gray-500 bg-gray-50 px-2.5 py-0.5 rounded-md border border-gray-100">
                          {topicSubtopics.length} {topicSubtopics.length === 1 ? 'podtéma' : topicSubtopics.length < 5 ? 'podtémata' : 'podtémat'}
                        </span>
                        {topic.isHidden ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider bg-gray-200/90 text-gray-700 border border-gray-300 px-2 py-0.5 rounded-md">
                            <EyeOff size={11} />
                            <span>Skryto</span>
                          </span>
                        ) : visibleSubtopicsCount === 0 ? (
                          <span
                            className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md"
                            title="Hlavní téma je odemčené, ale nemá žádné viditelné podtéma – studentům se prázdná karta nezobrazí."
                          >
                            <EyeOff size={11} />
                            <span>Skryto (0 viditelných podtémat)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-md">
                            <Eye size={11} />
                            <span>Viditelné ({visibleSubtopicsCount}/{topicSubtopics.length})</span>
                          </span>
                        )}
                        <h3 className={`text-xl sm:text-2xl font-black transition-colors ${
                           isTopicEffectivelyHidden
                             ? 'text-gray-500 group-hover:text-gray-800'
                             : 'text-[#1E1B18] group-hover:text-amber-800'
                        }`}>
                          {topic.title}
                        </h3>
                      </div>
                      {topic.description && (
                        <p className="text-gray-400 text-xs mt-0.5 font-medium line-clamp-2">{topic.description}</p>
                      )}
                    </div>
                  </div>

                  <div 
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end pt-2 sm:pt-0 border-t border-gray-100 sm:border-0 flex-wrap"
                  >
                    {/* Move Up / Down Buttons */}
                    <div className="flex items-center gap-0.5 bg-gray-50 p-1 rounded-xl border border-gray-200/60 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={index === 0}
                        onClick={() => handleMoveTopicUp(index)}
                        className="h-7 w-7 p-0 rounded-lg text-gray-500 hover:text-black hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                        title="Posunout nahoru"
                      >
                        <ArrowUp size={14} />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={index === topics.length - 1}
                        onClick={() => handleMoveTopicDown(index)}
                        className="h-7 w-7 p-0 rounded-lg text-gray-500 hover:text-black hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                        title="Posunout dolů"
                      >
                        <ArrowDown size={14} />
                      </Button>
                    </div>

                    {/* Toggle Topic Visibility Button */}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleTopicVisibility(topic)}
                      className={`rounded-xl font-bold text-xs h-9 px-3 flex items-center gap-1.5 cursor-pointer transition-colors ${
                        topic.isHidden
                          ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-300'
                          : 'bg-white hover:bg-gray-100 text-gray-700 border-gray-200'
                      }`}
                      title={
                        topic.isHidden
                          ? 'Zviditelnit téma pro studenty (pokud jsou všechna jeho podtémata skrytá, zviditelní se také)'
                          : 'Skrýt celé téma před studenty'
                      }
                    >
                      {topic.isHidden ? (
                        <>
                          <Eye size={14} className="text-emerald-700" />
                          <span>Zobrazit téma</span>
                        </>
                      ) : (
                        <>
                          <EyeOff size={14} className="text-gray-500" />
                          <span>Skrýt téma</span>
                        </>
                      )}
                    </Button>

                    <Button
                      onClick={() => handleOpenNewSubtopic(topic.id)}
                      size="sm"
                      className="flex-1 sm:flex-initial rounded-xl bg-gray-100 hover:bg-[#1E1B18] hover:text-white text-gray-800 font-bold text-xs h-9 px-3.5 transition-colors cursor-pointer justify-center"
                    >
                      <Plus size={14} className="mr-1" /> Přidat podtéma
                    </Button>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditingTopic(topic);
                          setIsTopicModalOpen(true);
                        }}
                        className="rounded-xl h-9 w-9 p-0 text-gray-500 hover:text-black cursor-pointer"
                        title="Upravit téma"
                      >
                        <Edit2 size={15} />
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteTopic(topic.id, topic.title)}
                        className="rounded-xl h-9 w-9 p-0 text-gray-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Smazat téma"
                      >
                        <Trash2 size={15} />
                      </Button>
                    </div>

                    {/* Expand/Collapse arrow in right corner */}
                    <button
                      type="button"
                      onClick={() => toggleTopic(topic.id)}
                      className="w-9 h-9 rounded-xl bg-gray-50 hover:bg-amber-100 flex items-center justify-center transition-colors ml-1 cursor-pointer shrink-0 border border-gray-100"
                      title={isExpanded ? 'Zabalit téma' : 'Rozbalit téma'}
                      aria-expanded={isExpanded}
                    >
                      <ChevronDown 
                        size={18} 
                        className={`text-gray-600 transition-transform duration-300 ${isExpanded ? 'rotate-180 text-amber-800' : ''}`} 
                      />
                    </button>
                  </div>
                </div>

                {/* Subtopics List (Rendered when isExpanded is true) */}
                {isExpanded && (
                  <div className="pt-4 border-t border-gray-100 mt-4 space-y-4">
                {topicSubtopics.length === 0 ? (
                  <p className="text-gray-400 text-xs italic py-2">
                    Toto téma zatím nemá žádná podtémata. Klikněte na "+ Přidat podtéma".
                  </p>
                ) : (
                  <div className="space-y-4">
                    {topicSubtopics.map((sub, subIdx) => {
                      const questions = questionsMap[sub.id] || [];
                      const isExpanded = !!expandedSubtopics[sub.id];

                      return (
                        <div 
                          key={sub.id}
                          onDragOver={(e) => handleDragOverSubtopic(e, sub.id)}
                          onDrop={(e) => handleDropSubtopic(e, sub.id, topic.id, topicSubtopics)}
                          className={`rounded-2xl border p-4 sm:p-5 space-y-4 transition-all ${
                            dragOverSubtopicId === sub.id
                              ? 'border-amber-500 ring-2 ring-amber-300 bg-amber-50/40 shadow-sm'
                              : sub.isHidden
                                ? 'border-dashed border-gray-300 bg-gray-100/60'
                                : 'border-gray-200/80 bg-[#FAF7F0]'
                          } ${draggedSubtopicId === sub.id ? 'opacity-40' : ''}`}
                        >
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                            <div className="space-y-1 flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                {/* Export Subtopic Checkbox */}
                                <input
                                  type="checkbox"
                                  aria-label={`Označit podtéma ${sub.title} pro export`}
                                  title="Označit toto procvičování pro export do Excelu"
                                  checked={selectedExportSubtopicIds.has(sub.id)}
                                  onChange={() => toggleSubtopicExportSelect(sub.id)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-4 h-4 rounded border-gray-300 text-emerald-700 accent-emerald-700 cursor-pointer shrink-0"
                                />

                                {/* Subtopic Drag Handle */}
                                <div 
                                  draggable={true}
                                  onDragStart={(e) => handleDragStartSubtopic(e, sub.id, topic.id)}
                                  onDragEnd={handleDragEndSubtopic}
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-7 h-7 rounded-lg bg-white hover:bg-amber-100 text-gray-400 hover:text-amber-900 border border-gray-200/90 flex items-center justify-center shrink-0 cursor-grab active:cursor-grabbing transition-colors shadow-2xs"
                                  title="Přetáhněte pro změnu pořadí podtématu"
                                >
                                  <GripVertical size={14} />
                                </div>

                                <button
                                  onClick={() => toggleSubtopic(sub.id)}
                                  className={`font-bold text-base hover:text-brand-blue flex items-center gap-1.5 cursor-pointer text-left ${
                                    sub.isHidden ? 'text-gray-500' : 'text-gray-900'
                                  }`}
                                >
                                  {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                                  <span>{sub.title}</span>
                                </button>

                                {sub.isHidden ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider bg-gray-200/90 text-gray-700 border border-gray-300 px-2 py-0.5 rounded-md">
                                    <EyeOff size={10} />
                                    <span>Skryto</span>
                                  </span>
                                ) : topic.isHidden ? (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider bg-gray-100 text-gray-500 border border-gray-200 px-2 py-0.5 rounded-md"
                                    title="Toto podtéma je zapnuté, ale nadřazené hlavní téma je momentálně skryté."
                                  >
                                    <EyeOff size={10} />
                                    <span>Skryto tématem</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-md">
                                    <Eye size={10} />
                                    <span>Viditelné</span>
                                  </span>
                                )}

                                <span className="text-[11px] font-bold text-gray-500 bg-white px-2.5 py-0.5 rounded-md border border-gray-200">
                                  {questions.length} {questions.length === 1 ? 'otázka' : questions.length < 5 ? 'otázky' : 'otázek'}
                                </span>

                                {sub.practiceConfig && (sub.practiceConfig.totalCount ?? 0) > 0 && (
                                  <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-md flex items-center gap-1 shadow-2xs" title="Aktivní konfigurace výběru otázek">
                                    <SlidersHorizontal size={11} />
                                    <span>
                                      Výběr {sub.practiceConfig.totalCount} ({sub.practiceConfig.easyCount ?? 0}L / {sub.practiceConfig.mediumCount ?? 0}S / {sub.practiceConfig.hardCount ?? 0}T)
                                    </span>
                                  </span>
                                )}

                                {sub.pairedMaterialId && (() => {
                                  const pairedMat = libraryMaterials.find(m => m.id === sub.pairedMaterialId);
                                  return (
                                    <span
                                      className="text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-md inline-flex items-center gap-1 shadow-2xs"
                                      title="Spárovaný materiál v knihovně Materiály (tlačítko Začít studovat)"
                                    >
                                      <MaterialYellowIcon size={12} />
                                      <span className="max-w-[200px] truncate">
                                        Spárováno: {pairedMat?.title || sub.pairedMaterialId}
                                      </span>
                                    </span>
                                  );
                                })()}

                                {studyUploadStatusBySubtopic[sub.id] && (
                                  studyUploadStatusBySubtopic[sub.id].status === 'error' ? (
                                    <span
                                      className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-md"
                                      title={studyUploadStatusBySubtopic[sub.id].message}
                                    >
                                      <AlertTriangle size={11} className="text-rose-600" />
                                      <span>Chyba nahrávání materiálu</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900 bg-amber-100 border border-amber-300 px-2.5 py-0.5 rounded-md animate-pulse">
                                      <Loader2 size={12} className="animate-spin text-amber-700" />
                                      <span>{studyUploadStatusBySubtopic[sub.id].message || 'Připravuji materiál...'}</span>
                                    </span>
                                  )
                                )}
                              </div>

                              {sub.description && (
                                <p className="text-gray-500 text-xs pl-6">{sub.description}</p>
                              )}
                            </div>

                            {/* Desktop Subtopic Action Buttons */}
                            <div className="hidden md:flex items-center gap-2 shrink-0 self-center flex-wrap">
                              {/* Subtopic Reorder Arrows Up / Down */}
                              <div className="flex items-center bg-white border border-gray-200 rounded-xl p-0.5 shadow-2xs">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={subIdx === 0 || isSavingSubtopicOrder}
                                  onClick={() => handleMoveSubtopicUp(topic.id, subIdx, topicSubtopics)}
                                  className="h-7 w-7 p-0 rounded-lg text-gray-500 hover:text-black hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                                  title="Posunout podtéma nahoru"
                                >
                                  <ArrowUp size={13} />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={subIdx === topicSubtopics.length - 1 || isSavingSubtopicOrder}
                                  onClick={() => handleMoveSubtopicDown(topic.id, subIdx, topicSubtopics)}
                                  className="h-7 w-7 p-0 rounded-lg text-gray-500 hover:text-black hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                                  title="Posunout podtéma dolů"
                                >
                                  <ArrowDown size={13} />
                                </Button>
                              </div>

                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleToggleSubtopicVisibility(sub)}
                                className={`rounded-xl font-bold text-xs h-8 px-2.5 flex items-center gap-1 cursor-pointer transition-colors ${
                                  sub.isHidden
                                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-300'
                                    : 'bg-white hover:bg-gray-100 text-gray-700 border-gray-200'
                                }`}
                                title={sub.isHidden ? 'Zviditelnit procvičování pro studenty' : 'Skrýt procvičování před studenty'}
                              >
                                {sub.isHidden ? (
                                  <>
                                    <Eye size={13} className="text-emerald-700" />
                                    <span>Zobrazit</span>
                                  </>
                                ) : (
                                  <>
                                    <EyeOff size={13} className="text-gray-500" />
                                    <span>Skrýt</span>
                                  </>
                                )}
                              </Button>

                              <Button
                                onClick={() => handleOpenNewQuestion(sub)}
                                size="sm"
                                className="rounded-xl bg-[#1E1B18] text-white hover:bg-[#332f2b] font-bold text-xs h-8 px-3 flex items-center gap-1 cursor-pointer"
                              >
                                <Plus size={13} />
                                <span>Přidat procvičování</span>
                              </Button>

                              <Button
                                onClick={() => handleOpenPracticeConfig(sub)}
                                variant="outline"
                                size="sm"
                                className="rounded-xl bg-white border-gray-200 hover:border-black text-gray-800 font-bold text-xs h-8 px-3 flex items-center gap-1 cursor-pointer"
                                title="Nastavit počet a distribuci obtížností pro studenty"
                              >
                                <SlidersHorizontal size={13} />
                                <span>Upravit Procvičování</span>
                              </Button>

                              <Button
                                onClick={() => handleOpenStudyContent(sub)}
                                variant="outline"
                                size="sm"
                                className="rounded-xl bg-white border-gray-200 hover:border-black text-gray-800 font-bold text-xs h-8 px-3 flex items-center gap-1 cursor-pointer"
                              >
                                <MaterialYellowIcon size={14} />
                                <span>Upravit Studium</span>
                              </Button>

                              <Button
                                onClick={() => window.open(`/study/${sub.id}`, '_blank', 'noopener,noreferrer')}
                                variant="outline"
                                size="sm"
                                className="rounded-xl bg-white border-gray-200 hover:border-black text-gray-800 font-bold text-xs h-8 px-3 flex items-center gap-1 cursor-pointer"
                                title="Otevřít náhled studia v nové záložce"
                              >
                                <Eye size={13} />
                                <span>Náhled studia</span>
                              </Button>

                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenEditSubtopic(sub)}
                                className="rounded-xl h-8 w-8 p-0 text-gray-500 hover:text-black cursor-pointer"
                                title="Upravit podtéma (název a popis)"
                              >
                                <Edit2 size={14} />
                              </Button>

                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteSubtopic(sub.id, sub.title)}
                                className="rounded-xl h-8 w-8 p-0 text-gray-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                title="Smazat podtéma"
                              >
                                <Trash2 size={14} />
                              </Button>
                            </div>

                            {/* Mobile Subtopic Action Bar */}
                            <div className="flex md:hidden items-center gap-2 w-full pt-2.5 border-t border-gray-200/70 justify-between">
                              <div className="flex items-center bg-white border border-gray-200 rounded-xl p-0.5 shadow-2xs">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={subIdx === 0 || isSavingSubtopicOrder}
                                  onClick={() => handleMoveSubtopicUp(topic.id, subIdx, topicSubtopics)}
                                  className="h-8 w-8 p-0 rounded-lg text-gray-500 hover:text-black hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                                  title="Posunout podtéma nahoru"
                                >
                                  <ArrowUp size={14} />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={subIdx === topicSubtopics.length - 1 || isSavingSubtopicOrder}
                                  onClick={() => handleMoveSubtopicDown(topic.id, subIdx, topicSubtopics)}
                                  className="h-8 w-8 p-0 rounded-lg text-gray-500 hover:text-black hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                                  title="Posunout podtéma dolů"
                                >
                                  <ArrowDown size={14} />
                                </Button>
                              </div>

                              <Button
                                onClick={() => handleOpenNewQuestion(sub)}
                                size="sm"
                                className="flex-1 rounded-xl bg-[#1E1B18] text-white hover:bg-[#332f2b] font-bold text-xs h-9 px-3 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                              >
                                <Plus size={14} />
                                <span>Přidat procvičování</span>
                              </Button>

                              <DropdownMenu>
                                <DropdownMenuTrigger
                                  className="rounded-xl h-9 w-9 p-0 bg-white border border-gray-200 hover:border-black text-gray-700 hover:text-black shrink-0 cursor-pointer flex items-center justify-center transition-all shadow-2xs hover:bg-gray-50"
                                  title="Další možnosti úpravy podtématu"
                                  aria-label="Další možnosti úpravy podtématu"
                                >
                                  <MoreVertical size={16} />
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56 rounded-2xl bg-white p-1.5 shadow-xl border border-gray-100 z-50 space-y-0.5">
                                  <DropdownMenuGroup>
                                    <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-wider text-gray-400 px-2 py-1">
                                      Úprava obsahu
                                    </DropdownMenuLabel>
                                    <DropdownMenuItem
                                      onClick={() => handleOpenStudyContent(sub)}
                                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold text-gray-800 hover:bg-amber-50 hover:text-amber-900 cursor-pointer transition-colors"
                                    >
                                      <BookCyanIcon size={15} />
                                      <span>Upravit Studium</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() => handleOpenPracticeConfig(sub)}
                                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold text-gray-800 hover:bg-indigo-50 hover:text-indigo-900 cursor-pointer transition-colors"
                                    >
                                      <SlidersHorizontal size={14} className="text-indigo-600" />
                                      <span>Upravit Procvičování</span>
                                    </DropdownMenuItem>
                                  </DropdownMenuGroup>

                                  <DropdownMenuSeparator className="my-1 bg-gray-100" />

                                  <DropdownMenuGroup>
                                    <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-wider text-gray-400 px-2 py-1">
                                      Správa podtématu
                                    </DropdownMenuLabel>
                                    <DropdownMenuItem
                                      onClick={() => handleToggleSubtopicVisibility(sub)}
                                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold text-gray-800 hover:bg-gray-100 cursor-pointer transition-colors"
                                    >
                                      {sub.isHidden ? (
                                        <>
                                          <Eye size={14} className="text-emerald-600" />
                                          <span>Zviditelnit pro studenty</span>
                                        </>
                                      ) : (
                                        <>
                                          <EyeOff size={14} className="text-gray-500" />
                                          <span>Skrýt před studenty</span>
                                        </>
                                      )}
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() => window.open(`/study/${sub.id}`, '_blank', 'noopener,noreferrer')}
                                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold text-gray-800 hover:bg-gray-100 cursor-pointer transition-colors"
                                    >
                                      <Eye size={14} className="text-gray-500" />
                                      <span>Náhled studia</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() => handleOpenEditSubtopic(sub)}
                                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold text-gray-800 hover:bg-gray-100 cursor-pointer transition-colors"
                                    >
                                      <Edit2 size={14} className="text-gray-500" />
                                      <span>Upravit název a popis</span>
                                    </DropdownMenuItem>
                                  </DropdownMenuGroup>

                                  <DropdownMenuSeparator className="my-1 bg-gray-100" />

                                  <DropdownMenuGroup>
                                    <DropdownMenuItem
                                      variant="destructive"
                                      onClick={() => handleDeleteSubtopic(sub.id, sub.title)}
                                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer transition-colors"
                                    >
                                      <Trash2 size={14} className="text-rose-600" />
                                      <span>Smazat podtéma</span>
                                    </DropdownMenuItem>
                                  </DropdownMenuGroup>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>

                          {/* Expanded Questions for this Subtopic */}
                          {isExpanded && (() => {
                            const selectedIdsForSub = (selectedQuestionsBySubtopic[sub.id] || []).filter(id =>
                              questions.some(q => q.id === id)
                            );
                            const allSelected = questions.length > 0 && selectedIdsForSub.length === questions.length;
                            const someSelected = selectedIdsForSub.length > 0 && !allSelected;

                            return (
                              <div className="pl-6 pt-3 border-t border-gray-200/60 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-gray-500">
                                  <div className="flex items-center gap-3">
                                    {questions.length > 0 && (
                                      <label className="inline-flex items-center gap-2 cursor-pointer select-none text-gray-700 hover:text-black">
                                        <input
                                          type="checkbox"
                                          checked={allSelected}
                                          ref={(el) => {
                                            if (el) el.indeterminate = someSelected;
                                          }}
                                          onChange={() => toggleSelectAllInSubtopic(sub.id, questions)}
                                          className="w-4 h-4 rounded border-gray-300 text-[#1E1B18] focus:ring-[#1E1B18] accent-[#1E1B18] cursor-pointer"
                                        />
                                        <span>
                                          {allSelected ? 'Zrušit výběr všech' : 'Vybrat vše'} ({questions.length})
                                        </span>
                                      </label>
                                    )}
                                    <span className="text-gray-400 hidden sm:inline">•</span>
                                    <span>Seznam otázek k procvičování</span>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    {selectedIdsForSub.length > 0 ? (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setSelectedQuestionsBySubtopic(prev => ({ ...prev, [sub.id]: [] }))
                                          }
                                          className="text-[11px] font-bold text-gray-500 hover:text-black px-2 py-1 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
                                        >
                                          Zrušit výběr
                                        </button>
                                        <Button
                                          type="button"
                                          size="sm"
                                          onClick={() => handleDeleteSelectedQuestions(sub, questions)}
                                          className="rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs h-8 px-3 flex items-center gap-1.5 cursor-pointer shadow-xs"
                                        >
                                          <Trash2 size={13} />
                                          <span>Smazat vybrané ({selectedIdsForSub.length})</span>
                                        </Button>
                                      </>
                                    ) : (
                                      <span className="text-gray-400">Typ: Volba ze 4 / Vepisovací</span>
                                    )}
                                  </div>
                                </div>

                                {questions.length === 0 ? (
                                  <p className="text-gray-400 text-xs italic py-2">
                                    Zatím žádné otázky. Klikněte na "+ Přidat procvičování" pro přidání otázky s volbou ze 4 nebo volnou odpovědí.
                                  </p>
                                ) : (
                                  <div className="space-y-2">
                                    {questions.map((q, qIdx) => {
                                      const isSelected = selectedIdsForSub.includes(q.id);
                                      return (
                                        <div 
                                          key={q.id}
                                          className={`p-3 rounded-xl border shadow-xs flex items-start justify-between gap-3 text-xs transition-colors ${
                                            isSelected
                                              ? 'bg-red-50/40 border-red-200 ring-1 ring-red-200/60'
                                              : 'bg-white border-gray-200/80'
                                          }`}
                                        >
                                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                            <input
                                              type="checkbox"
                                              checked={isSelected}
                                              onChange={() => {}}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                toggleSelectQuestion(sub.id, q.id, qIdx, questions, e.shiftKey);
                                              }}
                                              title="Označit otázku (Shift+klik pro označení rozsahu)"
                                              className="mt-0.5 w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 accent-red-600 cursor-pointer shrink-0"
                                            />
                                            <div className="space-y-1 min-w-0 flex-1">
                                              <div className="flex items-center gap-2">
                                                <span className="font-bold text-gray-400">{qIdx + 1}.</span>
                                                <span className={`px-2 py-0.5 rounded font-black text-[9px] uppercase tracking-wider ${
                                                  q.type === 'choice' ? 'bg-blue-50 text-blue-700' : q.type === 'self_check' ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-purple-50 text-purple-700'
                                                }`}>
                                                  {q.type === 'choice' ? '4 možnosti' : q.type === 'self_check' ? 'Self check' : 'Volná odpověď'}
                                                </span>
                                                <span className={`px-2 py-0.5 rounded font-black text-[9px] uppercase tracking-wider border ${
                                                  (q.difficulty || 'Střední') === 'Lehká' 
                                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
                                                    : (q.difficulty || 'Střední') === 'Těžká'
                                                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                                }`}>
                                                  {q.difficulty || 'Střední'}
                                                </span>
                                                {(q.svgContent || q.imageUrl) && (
                                                  <span className="px-2 py-0.5 rounded font-black text-[9px] uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1 shrink-0" title={q.svgContent ? 'Otázka má vložené vektorové SVG zadání' : 'Otázka má přiložený obrázek'}>
                                                    <ImageIcon size={10} />
                                                    <span>{q.svgContent ? 'SVG' : 'Obrázek'}</span>
                                                  </span>
                                                )}
                                                {(q.solutionSvgContent || q.solutionImageUrl) && (
                                                  <span className="px-2 py-0.5 rounded font-black text-[9px] uppercase tracking-wider bg-sky-50 text-sky-800 border border-sky-200 flex items-center gap-1 shrink-0" title="Otázka má přiložené vzorové řešení pro kontrolu">
                                                    <Eye size={10} />
                                                    <span>Řešení</span>
                                                  </span>
                                                )}
                                                {q.caseSensitive && (
                                                  <span 
                                                    className="px-2 py-0.5 rounded font-black text-[9px] uppercase tracking-wider bg-violet-50 text-violet-700 border border-violet-200 flex items-center gap-1 shrink-0" 
                                                    title="Otázka rozlišuje velká a malá písmena (case-sensitive)"
                                                  >
                                                    <span>Aa</span>
                                                    <span>Case-sensitive</span>
                                                  </span>
                                                )}
                                                <span className="font-bold text-gray-800 truncate">
                                                  {q.question.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()}
                                                </span>
                                              </div>
                                              <div className="pl-5 text-gray-500">
                                                Správná odpověď: <span className="font-bold text-emerald-700">{q.type === 'self_check' ? 'Vzorové řešení (Self-check)' : q.correctAnswer}</span>
                                              </div>
                                            </div>
                                          </div>

                                          <div className="flex items-center gap-1 shrink-0">
                                            <Button
                                              variant="ghost"
                                              size="sm"
                                              onClick={() => {
                                                setQuestionParentSubtopic(sub);
                                                setEditingQuestion(q);
                                                setIsQuestionModalOpen(true);
                                              }}
                                              className="rounded-lg h-7 w-7 p-0 text-gray-400 hover:text-black cursor-pointer"
                                            >
                                              <Edit2 size={12} />
                                            </Button>
                                            <Button
                                              variant="ghost"
                                              size="sm"
                                              onClick={() => handleDeleteQuestion(q.id, q.question)}
                                              className="rounded-lg h-7 w-7 p-0 text-gray-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                            >
                                              <Trash2 size={12} />
                                            </Button>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL 1: CREATE / EDIT TOPIC                                  */}
      {/* ------------------------------------------------------------- */}
      <Dialog open={isTopicModalOpen} onOpenChange={setIsTopicModalOpen}>
        <DialogContent className="rounded-3xl p-6 sm:p-8 w-full sm:max-w-xl bg-white shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl font-display font-black text-[#1E1B18]">
              {editingTopic?.id ? 'Upravit hlavní téma' : 'Nové hlavní téma'}
            </DialogTitle>
          </DialogHeader>


          <form onSubmit={handleSaveTopic} className="space-y-4 py-2">
            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">Předmět</label>
              <Input
                disabled
                value={activeSubject}
                className="rounded-xl h-11 bg-gray-100 font-bold"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">Název tématu *</label>
              <Input
                required
                value={editingTopic?.title || ''}
                onChange={e => setEditingTopic(prev => ({ ...prev, title: e.target.value }))}
                placeholder="Např. Počítání a čísla, Pravopis"
                className="rounded-xl h-11 font-medium"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">Popis tématu</label>
              <textarea
                rows={2}
                value={editingTopic?.description || ''}
                onChange={e => setEditingTopic(prev => ({ ...prev, description: e.target.value }))}
                placeholder="Stručný přehled okruhů v tomto tématu..."
                className="w-full rounded-xl border border-gray-200 p-3 text-sm focus:border-black outline-none font-medium"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">
                Krátký popis <span className="font-medium text-gray-400">(volitelné – zobrazí se na mobilech)</span>
              </label>
              <Input
                value={editingTopic?.shortDescription || ''}
                onChange={e => setEditingTopic(prev => ({ ...prev, shortDescription: e.target.value }))}
                maxLength={300}
                placeholder="Kratší verze popisu pro menší obrazovky..."
                className="rounded-xl h-11 font-medium"
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200/80 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                  {(editingTopic?.isHidden ?? !editingTopic?.id) ? (
                    <EyeOff size={14} className="text-gray-600" />
                  ) : (
                    <Eye size={14} className="text-emerald-600" />
                  )}
                  {(editingTopic?.isHidden ?? !editingTopic?.id)
                    ? 'Skryté před studenty'
                    : 'Viditelné pro studenty'}
                </span>
                <p className="text-[11px] text-gray-500 font-medium">
                  {!editingTopic?.id
                    ? 'Nové téma je ve výchozím stavu skryté, dokud jej nezviditelníte.'
                    : 'Určuje, zda se toto hlavní téma zobrazuje studentům v přehledu.'}
                </p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={Boolean(editingTopic?.isHidden ?? !editingTopic?.id)}
                  onChange={e =>
                    setEditingTopic(prev => ({ ...prev, isHidden: e.target.checked }))
                  }
                  className="w-4 h-4 rounded border-gray-300 text-[#1E1B18] focus:ring-[#1E1B18] accent-[#1E1B18] cursor-pointer"
                />
                <span className="text-xs font-bold text-gray-700">Skrýt téma</span>
              </label>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsTopicModalOpen(false)} className="rounded-xl">
                Zrušit
              </Button>
              <Button type="submit" className="rounded-xl bg-[#1E1B18] text-white font-bold">
                Uložit téma
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------- */}
      {/* MODAL 2: CREATE / EDIT SUBTOPIC (METADATA)                     */}
      {/* ------------------------------------------------------------- */}
      <Dialog open={isSubtopicModalOpen} onOpenChange={setIsSubtopicModalOpen}>
        <DialogContent className="rounded-3xl p-5 sm:p-8 w-full sm:max-w-xl bg-white max-h-[90vh] overflow-y-auto shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl font-display font-black text-[#1E1B18]">
              {editingSubtopic?.id ? 'Upravit podtéma' : 'Nové podtéma'}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveSubtopic} className="space-y-4 py-2">
            {/* Prominent Info Banner for Studovat Section */}
            <div className="bg-amber-50/90 border border-amber-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3.5 text-amber-950 shadow-xs">
              <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                <BookCyanIcon size={22} />
              </div>
              <div className="space-y-1">
                <h5 className="text-xs font-black uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                  Vytváříte podtéma i interaktivní sekci "Studovat"
                </h5>
                <p className="text-xs text-amber-800 font-medium leading-relaxed">
                  Tento formulář spravuje název a popis podtématu. Výukové materiály a kroky výkladu pro sekci <strong>Studovat</strong> můžete kdykoliv upravit samostatně kliknutím na tlačítko <strong>Upravit Studium</strong>.
                </p>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">Předmět</label>
              <Input
                disabled
                value={activeSubject}
                className="rounded-xl h-11 bg-gray-100 font-bold"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">Název podtémata *</label>
              <Input
                required
                value={editingSubtopic?.title || ''}
                onChange={e => setEditingSubtopic(prev => ({ ...prev, title: e.target.value }))}
                placeholder="Např. Zlomky a smíšená čísla"
                className="rounded-xl h-11 font-medium bg-white"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">Popis podtémata</label>
              <textarea
                rows={2}
                value={editingSubtopic?.description || ''}
                onChange={e => setEditingSubtopic(prev => ({ ...prev, description: e.target.value }))}
                placeholder="Krátké vysvětlení, co se zde student naučí..."
                className="w-full rounded-xl border border-gray-200 p-3 text-sm focus:border-black outline-none font-medium"
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200/80 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                  {(editingSubtopic?.isHidden ?? !editingSubtopic?.id) ? (
                    <EyeOff size={14} className="text-gray-600" />
                  ) : (
                    <Eye size={14} className="text-emerald-600" />
                  )}
                  {(editingSubtopic?.isHidden ?? !editingSubtopic?.id)
                    ? 'Skryté před studenty'
                    : 'Viditelné pro studenty'}
                </span>
                <p className="text-[11px] text-gray-500 font-medium">
                  {!editingSubtopic?.id
                    ? 'Nové podtéma vzniká jako skryté, abyste v klidu doplnili otázky a studium.'
                    : 'Určuje, zda je toto procvičování a studium viditelné v přehledu témat.'}
                </p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={Boolean(editingSubtopic?.isHidden ?? !editingSubtopic?.id)}
                  onChange={e =>
                    setEditingSubtopic(prev => ({ ...prev, isHidden: e.target.checked }))
                  }
                  className="w-4 h-4 rounded border-gray-300 text-[#1E1B18] focus:ring-[#1E1B18] accent-[#1E1B18] cursor-pointer"
                />
                <span className="text-xs font-bold text-gray-700">Skrýt cvičení</span>
              </label>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsSubtopicModalOpen(false)} className="rounded-xl cursor-pointer">
                Zrušit
              </Button>
              <Button type="submit" className="rounded-xl bg-[#1E1B18] text-white font-bold cursor-pointer">
                {editingSubtopic?.id ? 'Uložit podtéma' : 'Vytvořit podtéma'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------- */}
      {/* MODAL 2B: EDIT STUDY CONTENT & MATERIAL                        */}
      {/* ------------------------------------------------------------- */}
      <Dialog open={isStudyContentModalOpen} onOpenChange={setIsStudyContentModalOpen}>
        <DialogContent className="rounded-3xl p-4 sm:p-10 w-full sm:max-w-5xl lg:max-w-6xl xl:max-w-7xl bg-white max-h-[92vh] overflow-y-auto shadow-2xl">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-xs shrink-0">
                <BookCyanIcon size={22} />
              </div>
              <div>
                <DialogTitle className="text-2xl font-display font-black text-[#1E1B18]">
                  Studijní výklad: {editingStudySubtopic?.title || 'Podtéma'}
                </DialogTitle>
                <p className="text-xs text-gray-500 font-medium mt-0.5">
                  Správa grafického výukového listu, teoretického výkladu a jednotlivých kroků pro žáky.
                </p>
              </div>
            </div>
          </DialogHeader>

          <form 
            onSubmit={handleSaveStudyContent} 
            className="space-y-5 py-2"
            onFocusCapture={handleInputTrack}
            onSelectCapture={handleInputTrack}
            onKeyUpCapture={handleInputTrack}
            onMouseUpCapture={handleInputTrack}
          >
            {/* Grafický list této sekce Studovat (zcela nezávislý na knihovně Materiály) */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-700 block">
                Grafický výukový list (PDF / SVG)
              </label>

              <PdfSvgDropzone
                userId={effectiveUserId}
                valueSvgString={studyDropFile ? (studyDropFile.svgString || '') : (studyFileCleared ? '' : (editingStudySubtopic?.svgContent || ''))}
                valueSvgUrl={studyDropFile ? (studyDropFile.svgUrl || '') : (studyFileCleared ? '' : (editingStudySubtopic?.svgUrl || ''))}
                valueFileUrl={
                  studyDropFile
                    ? (studyDropFile.fileData || studyDropFile.pdfUrl || studyDropFile.svgUrl || '')
                    : (studyFileCleared ? '' : (editingStudySubtopic?.fileUrl || editingStudySubtopic?.pdfUrl || editingStudySubtopic?.svgUrl || ''))
                }
                valueFileType={studyDropFile ? (studyDropFile.fileType || '') : (studyFileCleared ? '' : (editingStudySubtopic?.fileType || ''))}
                valueThumbnailUrl={
                  studyDropFile
                    ? (studyDropFile.thumbnailDataUrl || studyDropFile.thumbnail || '')
                    : (studyFileCleared ? '' : (editingStudySubtopic?.thumbnailUrl || ''))
                }
                fileName={
                  studyDropFile
                    ? studyDropFile.fileName
                    : (studyFileCleared ? '' : (editingStudySubtopic?.originalName || (editingStudySubtopic?.fileUrl || editingStudySubtopic?.svgUrl ? 'Přiřazený soubor' : '')))
                }
                isProcessing={Boolean(
                  editingStudySubtopic?.id &&
                  (studyUploadStatusBySubtopic[editingStudySubtopic.id]?.status === 'uploading' ||
                    studyUploadStatusBySubtopic[editingStudySubtopic.id]?.status === 'processing')
                )}
                processingMessage={editingStudySubtopic?.id ? studyUploadStatusBySubtopic[editingStudySubtopic.id]?.message : undefined}
                onChange={(res) => {
                  if (res) {
                    setStudyDropFile(res);
                    setStudyFileCleared(false);
                    setEditingStudySubtopic(prev => ({
                      ...prev,
                      hasStudyMaterial: true
                    }));
                  } else {
                    setStudyDropFile(null);
                    setStudyFileCleared(true);
                    setEditingStudySubtopic(prev => ({
                      ...prev,
                      materialId: null,
                      fileUrl: null,
                      pdfUrl: null,
                      downloadUrl: null,
                      thumbnailUrl: null,
                      fileType: null,
                      originalName: null,
                      svgContent: '',
                      svgUrl: ''
                    }));
                  }
                }}
              />
            </div>

            {/* Ruční spárování 1:1 s materiálem z knihovny Materiály (pouze pro proklik Začít studovat) */}
            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label
                  htmlFor="study-paired-material-select"
                  className="text-xs font-black text-amber-950 flex items-center gap-1.5"
                >
                  <MaterialYellowIcon size={15} />
                  <span>Spárovaný studijní materiál (pro proklik z knihovny Materiály)</span>
                </label>
                {editingStudySubtopic?.pairedMaterialId && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditingStudySubtopic(prev => (prev ? { ...prev, pairedMaterialId: null } : prev))
                    }
                    className="text-[11px] font-bold text-amber-800 hover:text-amber-950 underline cursor-pointer"
                  >
                    Odpárovat materiál
                  </button>
                )}
              </div>
              <p className="text-[11px] text-amber-900/80 font-medium leading-relaxed">
                Nepřepisuje grafický list této sekce Studovat nahraný výše. Slouží výhradně pro zobrazení tlačítka „Začít studovat“ u vybraného materiálu v knihovně (striktní vazba 1:1).
              </p>
              {(() => {
                const targetSubj = normalizeSubjectName(editingStudySubtopic?.subjectId || activeSubject);
                const subjectMaterials = libraryMaterials.filter(
                  m => normalizeSubjectName(m.subject) === targetSubj
                );
                const pairedElsewhereByMatId = new Map<string, PracticeSubtopic>();
                for (const s of allSubtopicsForPairing) {
                  if (s.id !== editingStudySubtopic?.id && s.pairedMaterialId) {
                    pairedElsewhereByMatId.set(s.pairedMaterialId, s);
                  }
                }
                const selectedMatId = editingStudySubtopic?.pairedMaterialId || '';
                const conflictSub = selectedMatId ? pairedElsewhereByMatId.get(selectedMatId) : undefined;
                return (
                  <div className="space-y-2">
                    <select
                      id="study-paired-material-select"
                      value={selectedMatId}
                      onChange={(e) => {
                        const val = e.target.value || null;
                        setEditingStudySubtopic(prev => (prev ? { ...prev, pairedMaterialId: val } : prev));
                      }}
                      className="w-full h-10 px-3 rounded-xl border border-amber-200 text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-[#1E1B18]"
                    >
                      <option value="">-- Nespárováno (bez prokliku z Materiálů) --</option>
                      {subjectMaterials.map(m => {
                        const existingOwner = pairedElsewhereByMatId.get(m.id);
                        const suffix = existingOwner ? ` (již spárováno s: ${existingOwner.title})` : '';
                        return (
                          <option key={m.id} value={m.id}>
                            {m.title}{suffix}
                          </option>
                        );
                      })}
                    </select>
                    {conflictSub && (
                      <p className="text-[11px] font-bold text-amber-900 bg-amber-100/90 border border-amber-300 rounded-xl px-3 py-1.5 flex items-center gap-1.5">
                        <AlertTriangle size={13} className="shrink-0 text-amber-700" />
                        <span>
                          Tento materiál je momentálně spárovaný s podtématem „{conflictSub.title}“. Po uložení se automaticky přepáruje sem (1:1).
                        </span>
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <label className="text-xs font-bold text-gray-700 block">
                  Teoretický výklad / Popis látky (zobrazí se, pokud není nahrán soubor výše)
                </label>
                {Boolean(studyDropFile || (!studyFileCleared && (editingStudySubtopic?.svgContent || editingStudySubtopic?.svgUrl || editingStudySubtopic?.fileUrl || editingStudySubtopic?.pdfUrl))) ? (
                  <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg shrink-0">
                    Nahrán soubor – žákům se zobrazí grafický list místo tohoto textu
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg shrink-0">
                    Aktivní – zobrazí se žákům v sekci Studium (podporuje HTML, obrázky, KaTeX & Markdown)
                  </span>
                )}
              </div>

              <QuickFormulaToolbar 
                size="xs"
                onInsert={insertSnippetAtCursor}
              />

              {/* HTML & Image Formatting Toolbar + Textarea Container */}
              <div className="rounded-xl border border-gray-200 overflow-hidden bg-white focus-within:border-black transition-colors">
                {renderHtmlFormattingBar(
                  (tag) => applyHtmlTagToTextarea(
                    studyTheoryTextareaRef.current,
                    editingStudySubtopic?.studyTheory || '',
                    tag,
                    (nextVal) => setEditingStudySubtopic(prev => ({ ...prev, studyTheory: nextVal }))
                  ),
                  { onUpload: (e) => handleTheoryImageUpload(e) }
                )}

                <textarea
                  ref={studyTheoryTextareaRef}
                  rows={8}
                  value={editingStudySubtopic?.studyTheory || ''}
                  onChange={e => setEditingStudySubtopic(prev => ({ ...prev, studyTheory: e.target.value }))}
                  placeholder="<p>Podrobné vysvětlení pravidel, pouček a vzorců...</p>&#10;<h2>Nadpis sekce</h2>&#10;<p>Text výkladu...</p>"
                  className="w-full p-3.5 text-xs sm:text-sm font-mono outline-none leading-relaxed bg-white resize-y"
                />
              </div>

              {editingStudySubtopic?.studyTheory?.trim() && (
                <div className="p-4 bg-gray-50/80 rounded-2xl border border-gray-200 space-y-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-gray-500 block">
                    Živý náhled teoretického výkladu:
                  </span>
                  <div className="p-4 bg-white rounded-xl border border-gray-100 text-sm text-gray-800 shadow-2xs">
                    <MathRenderer
                      content={editingStudySubtopic.studyTheory}
                      imageMap={editingStudySubtopic.sampleProblem?.theoryImages}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Steps Builder */}
            <div className="space-y-4 pt-4 border-t border-gray-100">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm text-[#1E1B18] flex items-center gap-1.5">
                    <CorrectCyanIcon size={16} />
                    Kroky řešení a výkladu (krok za krokem)
                  </h4>
                  <p className="text-xs text-gray-500 font-medium mt-0.5">
                    U každého kroku můžete kromě výkladu přidat i kontrolní 4-volbový kvíz a bublinku s tipem od lektora.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={addStep}
                  className="rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-xs h-8 px-3 flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus size={14} /> Přidat krok
                </Button>
              </div>

              {(!editingStudySubtopic?.studySteps || editingStudySubtopic.studySteps.length === 0) ? (
                <div className="text-center py-6 px-4 bg-gray-50 rounded-2xl border border-dashed border-gray-200 space-y-2">
                  <p className="text-xs text-gray-400 font-medium">Toto podtéma zatím nemá žádné studijní kroky.</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addStep}
                    className="rounded-xl text-xs font-bold cursor-pointer"
                  >
                    <Plus size={13} className="mr-1" /> Vytvořit první krok
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  {editingStudySubtopic.studySteps.map((step, idx) => (
                    <div key={idx} className="p-4 sm:p-5 rounded-2xl border border-gray-200 bg-gray-50/60 space-y-4 relative">
                      {/* Step Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 flex-1 min-w-0">
                          <span className="w-7 h-7 rounded-xl bg-[#1E1B18] text-[#FAF7F0] font-black text-xs flex items-center justify-center shrink-0 shadow-sm">
                            {idx + 1}
                          </span>
                          <Input
                            value={step.title}
                            onChange={e => updateStep(idx, 'title', e.target.value)}
                            placeholder={`Název kroku ${idx + 1} (např. Určení kořene slova)`}
                            className="h-10 rounded-xl text-sm font-bold bg-white"
                          />
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => removeStep(idx)}
                          className="h-9 w-9 p-0 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl shrink-0 cursor-pointer"
                          title="Smazat krok"
                        >
                          <Trash2 size={16} />
                        </Button>
                      </div>

                      {/* Step Explanation Content */}
                      <div className="space-y-2 pl-0 sm:pl-9">
                        <div className="flex items-center justify-between">
                          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                            Výkladový text kroku * (Podporuje HTML, obrázky, KaTeX & Markdown)
                          </label>
                        </div>
                        <QuickFormulaToolbar 
                          size="xs"
                          onInsert={insertSnippetAtCursor}
                        />
                        <div className="rounded-xl border border-gray-200 overflow-hidden bg-white focus-within:border-black transition-colors">
                          {renderHtmlFormattingBar(
                            (tag) => applyHtmlTagToTextarea(
                              stepContentTextareaRefs.current[idx] || null,
                              step.content || '',
                              tag,
                              (nextVal) => updateStep(idx, 'content', nextVal)
                            ),
                            { onUpload: (e) => handleTheoryImageUpload(e, idx) }
                          )}
                          <textarea
                            ref={el => { stepContentTextareaRefs.current[idx] = el; }}
                            rows={4}
                            value={step.content}
                            onChange={e => updateStep(idx, 'content', e.target.value)}
                            placeholder="Podrobné vysvětlení a postup v rámci tohoto kroku (můžete použít i HTML tagy či vložit obrázek)..."
                            className="w-full p-3 text-xs sm:text-sm font-mono bg-white focus:outline-none leading-relaxed resize-y"
                          />
                        </div>
                        {step.content && (
                          <div className="p-3 bg-white rounded-xl border border-gray-200 text-xs space-y-1 shadow-2xs">
                            <span className="font-bold text-gray-500 block">Náhled výkladu kroku:</span>
                            <MathRenderer
                              content={step.content}
                              imageMap={editingStudySubtopic.sampleProblem?.theoryImages}
                            />
                          </div>
                        )}
                      </div>

                      {/* Step Image / SVG */}
                      <div className="space-y-2.5 bg-[#FAF7F0] p-4 rounded-2xl border border-gray-200/80 ml-0 sm:ml-9">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                            <ImageIcon size={15} className="text-amber-600" />
                            <span>Grafický podklad / Obrázek ke kroku (volitelné — vloží se jako čisté SVG)</span>
                          </label>
                          {(step.svgContent || step.imageUrl || step.fileUrl || step.pdfUrl) && (
                            <button
                              type="button"
                              onClick={() => handleRemoveStepImage(idx)}
                              className="text-xs font-bold text-red-600 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 size={13} />
                              <span>Odebrat obrázek</span>
                            </button>
                          )}
                        </div>

                        {uploadingStepIdx === idx ? (
                          <div className="border-2 border-dashed border-amber-300 bg-amber-50/70 rounded-2xl p-5 text-center space-y-2 animate-pulse">
                            <div className="w-7 h-7 border-3 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto" />
                            <p className="font-bold text-xs text-amber-900">{stepConversionMsg || 'Nahrávám a připravuji soubor pro krok...'}</p>
                          </div>
                        ) : (step.svgContent || step.imageUrl || step.fileUrl || step.pdfUrl) ? (
                          <div className="rounded-xl border border-gray-200 bg-white p-3 flex flex-col items-center justify-center space-y-2.5 shadow-2xs">
                            <div className="max-h-64 w-full overflow-y-auto flex justify-center pointer-events-none select-none">
                              <InlineStudyMedia
                                svgContent={step.svgContent}
                                fileUrl={step.fileUrl}
                                pdfUrl={step.pdfUrl}
                                imageUrl={step.imageUrl}
                                fileType={step.fileType}
                                originalName={step.originalName}
                                alt={`Náhled ke kroku ${idx + 1}`}
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleRemoveStepImage(idx)}
                                className="px-2.5 py-1 bg-red-50 text-red-700 hover:bg-red-100 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                              >
                                Změnit / Smazat obrázek
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="flex flex-col sm:flex-row items-center gap-2.5">
                              {/* File Upload Button */}
                              <label className="w-full sm:w-auto px-4 py-2 bg-white hover:bg-gray-50 border border-gray-300 rounded-xl text-xs font-bold text-gray-700 flex items-center justify-center gap-2 cursor-pointer shadow-2xs hover:border-black transition-all shrink-0">
                                <Upload size={14} className="text-amber-600" />
                                <span>Nahrát obrázek / SVG / PDF ke kroku</span>
                                <input
                                  type="file"
                                  accept=".pdf,.svg,.png,.jpg,.jpeg,.webp,image/*,application/pdf"
                                  className="hidden"
                                  onChange={(e) => handleStepImageUpload(idx, e)}
                                  disabled={uploadingStepIdx !== null}
                                />
                              </label>

                              <span className="text-xs text-gray-400 font-semibold shrink-0">nebo URL:</span>

                              {/* URL Input */}
                              <div className="flex-1 w-full">
                                <Input
                                  type="text"
                                  placeholder="https://... nebo /materials/obrazek.svg"
                                  value={step.imageUrl || ''}
                                  onChange={e => handleStepImageUrlChange(idx, e.target.value)}
                                  className="rounded-xl h-9 text-xs bg-white"
                                />
                              </div>
                            </div>
                            <p className="text-[11px] text-gray-400 font-medium">
                              Nahraný soubor se automaticky převede na čisté vložené SVG (bez stahování a ovládacích prvků) přímo v kartě tohoto kroku.
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Sub-grid: 4-choice Quiz + Tutor Tip */}
                      <div className="pl-0 sm:pl-9 pt-3 border-t border-gray-200/60 grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* 4-choice Test Question */}
                        <div className="space-y-3 bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
                          <div className="space-y-1">
                            <h5 className="text-[11px] font-black text-blue-700 uppercase tracking-wider flex items-center gap-1.5">
                              <CorrectCyanIcon size={14} /> Kontrolní otázka ke kroku (volitelná)
                            </h5>
                            <p className="text-[11px] text-gray-400 font-medium">
                              Otázka pro ověření pochopení tohoto konkrétního kroku (výběr ze 4 možností).
                            </p>
                          </div>

                          <Input
                            value={step.testQuestion || ''}
                            onChange={e => updateStep(idx, 'testQuestion', e.target.value)}
                            placeholder="Znění kontrolní otázky..."
                            className="h-9 text-xs rounded-xl bg-gray-50/80 font-medium"
                          />

                          <div className="space-y-2 pt-1">
                            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                              Možnosti A–D (kliknutím na písmeno označte správnou)
                            </span>
                            {[0, 1, 2, 3].map(optIdx => {
                              const letter = ['A', 'B', 'C', 'D'][optIdx];
                              const val = step.testOptions?.[optIdx] || '';
                              const isCorrect = Boolean(val && step.correctAnswer === val);

                              return (
                                <div key={optIdx} className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (val) {
                                        updateStep(idx, 'correctAnswer', val);
                                      }
                                    }}
                                    className={`w-7 h-7 rounded-lg text-xs font-black flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                                      isCorrect
                                        ? 'bg-emerald-600 text-white shadow-xs'
                                        : 'bg-gray-100 hover:bg-gray-200 text-gray-600'
                                    }`}
                                    title={isCorrect ? 'Označeno jako správná odpověď' : `Klikněte pro nastavení ${letter} jako správné`}
                                  >
                                    {letter}
                                  </button>
                                  <Input
                                    value={val}
                                    onChange={e => {
                                      const newVal = e.target.value;
                                      const wasCorrect = step.correctAnswer === val;
                                      updateStepOption(idx, optIdx, newVal);
                                      if (wasCorrect) {
                                        updateStep(idx, 'correctAnswer', newVal);
                                      }
                                    }}
                                    placeholder={`Možnost ${letter}`}
                                    className={`h-8 text-xs rounded-xl ${isCorrect ? 'border-emerald-500 bg-emerald-50/40 font-bold text-emerald-950' : 'bg-gray-50'}`}
                                  />
                                  {isCorrect && (
                                    <span className="text-[10px] font-black text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md uppercase tracking-wider shrink-0">
                                      Správná
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          <div className="space-y-1.5 pt-1.5 border-t border-gray-100">
                            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                              Zvolená správná odpověď:
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {[0, 1, 2, 3].map(optIdx => {
                                const letter = ['A', 'B', 'C', 'D'][optIdx];
                                const val = step.testOptions?.[optIdx]?.trim();
                                const isCorrect = Boolean(val && step.correctAnswer === val);
                                if (!val) return null;

                                return (
                                  <button
                                    key={optIdx}
                                    type="button"
                                    onClick={() => updateStep(idx, 'correctAnswer', val)}
                                    className={`flex items-center gap-2 p-1.5 px-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                      isCorrect
                                        ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500 shadow-2xs'
                                        : 'bg-white border-gray-200 hover:bg-gray-50'
                                    }`}
                                  >
                                    <span className={`w-5 h-5 rounded-md text-[10px] font-black flex items-center justify-center shrink-0 ${
                                      isCorrect ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-700'
                                    }`}>
                                      {letter}
                                    </span>
                                    <div className="flex-1 min-w-0 text-xs font-bold text-gray-900 truncate">
                                      <MathRenderer content={val} inline />
                                    </div>
                                    {isCorrect && (
                                      <span className="text-[9px] font-black text-emerald-700 bg-emerald-100 px-1.5 py-0.2 rounded uppercase shrink-0">
                                        ✓
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                            {step.correctAnswer && (
                              <div className="flex items-center gap-1.5 p-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-950 mt-1">
                                <span className="text-[10px] uppercase tracking-wider text-emerald-700">Správně:</span>
                                <MathRenderer content={step.correctAnswer} inline />
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Tutor Tip */}
                        <div className="space-y-3 bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col">
                          <div className="space-y-1">
                            <h5 className="text-[11px] font-black text-amber-700 uppercase tracking-wider flex items-center gap-1.5">
                              <BulbYellowIcon size={16} /> Bublinka s tipem od lektora
                            </h5>
                            <p className="text-[11px] text-gray-400 font-medium">
                              Tento tip se studentovi zobrazí v přehledné bublince až po rozkliknutí tlačítka u kroku.
                            </p>
                          </div>
                          <textarea
                            value={step.tutorTip || ''}
                            onChange={e => updateStep(idx, 'tutorTip', e.target.value)}
                            rows={6}
                            placeholder="Extra doporučení lektora, pomůcka, trik nebo častá chyba v tomto kroku..."
                            className="w-full flex-1 p-3 rounded-xl border border-gray-200 text-xs bg-gray-50/70 focus:outline-none focus:ring-1 focus:ring-black resize-none font-medium leading-relaxed"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsStudyContentModalOpen(false)} className="rounded-xl cursor-pointer">
                Zrušit
              </Button>
              <Button type="submit" disabled={isSavingStudyContent} className="rounded-xl bg-[#1E1B18] text-white font-bold cursor-pointer inline-flex items-center gap-2">
                {isSavingStudyContent && <Loader2 size={14} className="animate-spin" />}
                <span>{isSavingStudyContent ? 'Ukládám...' : 'Uložit studium'}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------- */}
      {/* MODAL 2C: EDIT PRACTICE CONFIGURATION ("Upravit Procvičování") */}
      {/* ------------------------------------------------------------- */}
      <Dialog open={isPracticeConfigModalOpen} onOpenChange={setIsPracticeConfigModalOpen}>
        <DialogContent className="rounded-3xl p-5 sm:p-8 w-full sm:max-w-xl bg-white max-h-[90vh] overflow-y-auto shadow-2xl">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
                <SlidersHorizontal size={20} />
              </div>
              <div>
                <DialogTitle className="text-2xl font-display font-black text-[#1E1B18]">
                  Upravit Procvičování
                </DialogTitle>
                <p className="text-xs text-gray-500 font-medium mt-0.5">
                  {configuringSubtopic?.title || 'Podtéma'}
                </p>
              </div>
            </div>
          </DialogHeader>

          {configuringSubtopic && (() => {
            const subQuestions = questionsMap[configuringSubtopic.id] || [];
            const availableEasy = subQuestions.filter(q => (q.difficulty || 'Střední') === 'Lehká').length;
            const availableMed = subQuestions.filter(q => (q.difficulty || 'Střední') === 'Střední').length;
            const availableHard = subQuestions.filter(q => (q.difficulty || 'Střední') === 'Těžká').length;
            const totalAvailable = subQuestions.length;
            const currentTotal = (Number(practiceConfigForm.easyCount) || 0) + (Number(practiceConfigForm.mediumCount) || 0) + (Number(practiceConfigForm.hardCount) || 0);

            return (
              <form onSubmit={handleSavePracticeConfig} className="space-y-5 py-2">
                {/* Bank status overview */}
                <div className="bg-gray-50/80 p-4 rounded-2xl border border-gray-200/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                      Otázky v bance podtématu:
                    </span>
                    <span className="text-xs font-black text-gray-800">
                      Celkem {totalAvailable} {totalAvailable === 1 ? 'otázka' : totalAvailable < 5 ? 'otázky' : 'otázek'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                    <div className="p-2.5 bg-emerald-50/70 border border-emerald-200/70 rounded-xl">
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 block">Lehké</span>
                      <span className="text-lg font-black text-emerald-900">{availableEasy}</span>
                    </div>
                    <div className="p-2.5 bg-amber-50/70 border border-amber-200/70 rounded-xl">
                      <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 block">Střední</span>
                      <span className="text-lg font-black text-amber-900">{availableMed}</span>
                    </div>
                    <div className="p-2.5 bg-rose-50/70 border border-rose-200/70 rounded-xl">
                      <span className="text-[10px] font-black uppercase tracking-wider text-rose-800 block">Těžké</span>
                      <span className="text-lg font-black text-rose-900">{availableHard}</span>
                    </div>
                  </div>
                </div>

                {/* Form fields: counts per difficulty */}
                <div className="space-y-3">
                  <h5 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                    Kolik otázek vylosovat pro žáka:
                  </h5>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-3 p-3 bg-white border border-gray-200 rounded-2xl">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                        <div>
                          <label className="text-xs font-bold text-gray-800 block">Počet lehkých otázek</label>
                          <span className="text-[10px] text-gray-400">Dostupných: {availableEasy}</span>
                        </div>
                      </div>
                      <Input
                        type="number"
                        min="0"
                        value={practiceConfigForm.easyCount}
                        onChange={e => setPracticeConfigForm(prev => ({ ...prev, easyCount: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                        className="w-24 h-10 text-center font-bold text-sm rounded-xl"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 p-3 bg-white border border-gray-200 rounded-2xl">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                        <div>
                          <label className="text-xs font-bold text-gray-800 block">Počet středních otázek</label>
                          <span className="text-[10px] text-gray-400">Dostupných: {availableMed}</span>
                        </div>
                      </div>
                      <Input
                        type="number"
                        min="0"
                        value={practiceConfigForm.mediumCount}
                        onChange={e => setPracticeConfigForm(prev => ({ ...prev, mediumCount: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                        className="w-24 h-10 text-center font-bold text-sm rounded-xl"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 p-3 bg-white border border-gray-200 rounded-2xl">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                        <div>
                          <label className="text-xs font-bold text-gray-800 block">Počet těžkých otázek</label>
                          <span className="text-[10px] text-gray-400">Dostupných: {availableHard}</span>
                        </div>
                      </div>
                      <Input
                        type="number"
                        min="0"
                        value={practiceConfigForm.hardCount}
                        onChange={e => setPracticeConfigForm(prev => ({ ...prev, hardCount: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                        className="w-24 h-10 text-center font-bold text-sm rounded-xl"
                      />
                    </div>
                  </div>
                </div>

                {/* Status Callout */}
                <div className={`p-4 rounded-2xl border text-xs font-medium space-y-1 ${
                  currentTotal > 0
                    ? 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
                    : 'bg-gray-50 border-gray-200 text-gray-600'
                }`}>
                  <div className="flex items-center justify-between font-bold">
                    <span>Celkem otázek pro žáka:</span>
                    <span className="text-sm font-black text-indigo-700">
                      {currentTotal > 0 ? `${currentTotal} otázek` : 'Všechny otázky (bez omezení)'}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 leading-relaxed">
                    {currentTotal > 0
                      ? 'Při spuštění procvičování systém náhodně vylosuje zadané počty a seřadí je od lehkých po těžké.'
                      : 'Při zadání 0 (nebo nevyplnění) dostane student k procvičení všechny otázky z banky.'}
                  </p>

                  {(practiceConfigForm.easyCount > availableEasy ||
                    practiceConfigForm.mediumCount > availableMed ||
                    practiceConfigForm.hardCount > availableHard) && (
                    <div className="pt-1 text-amber-800 font-bold flex items-center gap-1">
                      <AlertTriangle size={13} className="shrink-0" />
                      <span>
                        Upozornění: Požadovaný počet některých otázek přesahuje aktuální počet v bance. Žákovi se vygeneruje tolik otázek, kolik jich je reálně k dispozici.
                      </span>
                    </div>
                  )}
                </div>

                <DialogFooter className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={handleResetPracticeConfig}
                    className="text-xs text-gray-500 hover:text-red-600 rounded-xl cursor-pointer w-full sm:w-auto"
                  >
                    Resetovat na všechny otázky
                  </Button>

                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setIsPracticeConfigModalOpen(false)}
                      className="rounded-xl cursor-pointer"
                    >
                      Zrušit
                    </Button>
                    <Button
                      type="submit"
                      className="rounded-xl bg-[#1E1B18] text-white font-bold cursor-pointer"
                    >
                      Uložit nastavení
                    </Button>
                  </div>
                </DialogFooter>
              </form>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------- */}
      {/* MODAL 3: CREATE / EDIT QUESTION (CHOICE OR OPEN)              */}
      {/* ------------------------------------------------------------- */}
      <Dialog open={isQuestionModalOpen} onOpenChange={setIsQuestionModalOpen}>
        <DialogContent className="rounded-3xl p-6 sm:p-10 w-full sm:max-w-3xl lg:max-w-4xl bg-white max-h-[92vh] overflow-y-auto shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl font-display font-black text-[#1E1B18]">
              {editingQuestion?.id ? 'Upravit otázku' : 'Nová otázka'}
            </DialogTitle>
          </DialogHeader>

          <form 
            onSubmit={handleSaveQuestion} 
            className="space-y-5 py-2"
            onFocusCapture={handleInputTrack}
            onSelectCapture={handleInputTrack}
            onKeyUpCapture={handleInputTrack}
            onMouseUpCapture={handleInputTrack}
          >
            {/* Type & Difficulty selector grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1.5">Typ otázky</label>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingQuestion(prev => ({ 
                      ...prev, 
                      type: 'choice',
                      options: prev?.options?.length ? prev.options : ['', '', '', '']
                    }))}
                    className={`p-2 rounded-xl border font-bold text-xs flex items-center justify-center gap-1 cursor-pointer transition-all ${
                      editingQuestion?.type === 'choice'
                        ? 'bg-[#1E1B18] text-white border-transparent shadow-sm'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    4 možnosti
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditingQuestion(prev => ({ ...prev, type: 'open' }))}
                    className={`p-2 rounded-xl border font-bold text-xs flex items-center justify-center gap-1 cursor-pointer transition-all ${
                      editingQuestion?.type === 'open'
                        ? 'bg-[#1E1B18] text-white border-transparent shadow-sm'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    Volná odpověď
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditingQuestion(prev => ({ ...prev, type: 'self_check', options: [] }))}
                    className={`p-2 rounded-xl border font-bold text-xs flex items-center justify-center gap-1 cursor-pointer transition-all ${
                      editingQuestion?.type === 'self_check'
                        ? 'bg-[#1E1B18] text-white border-transparent shadow-sm'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    Self check
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1.5">Obtížnost otázky</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Lehká', 'Střední', 'Těžká'] as const).map(diff => {
                    const isSelected = (editingQuestion?.difficulty || 'Střední') === diff;
                    const colorClasses = diff === 'Lehká'
                      ? (isSelected ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm' : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/60')
                      : diff === 'Těžká'
                        ? (isSelected ? 'bg-rose-600 text-white border-rose-600 shadow-sm' : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100/60')
                        : (isSelected ? 'bg-amber-500 text-white border-amber-500 shadow-sm' : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/60');

                    return (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setEditingQuestion(prev => prev ? ({ ...prev, difficulty: diff }) : null)}
                        className={`p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${colorClasses}`}
                      >
                        <span>{diff}</span>
                        {isSelected && <span className="text-[10px]">✓</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Jediná univerzální sekce Matematika: pro celý formulář otázky */}
            <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs pb-1 pt-0.5">
              <QuickFormulaToolbar 
                onInsert={insertSnippetAtCursor}
              />
            </div>

            {/* Question Text with Live Preview */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-700 block">Zadání otázky *</label>
                <span className="text-[11px] text-gray-400">Podporuje HTML, KaTeX & Markdown ($vzor$ / $$blok$$)</span>
              </div>

              <div className="rounded-xl border border-gray-200 overflow-hidden bg-white focus-within:border-black transition-colors">
                {renderHtmlFormattingBar(
                  (tag) => applyHtmlTagToTextarea(
                    questionTextareaRef.current,
                    editingQuestion?.question || '',
                    tag,
                    (nextVal) => setEditingQuestion(prev => ({ ...prev, question: nextVal }))
                  )
                )}

                <textarea
                  ref={questionTextareaRef}
                  required
                  data-field="question"
                  rows={4}
                  value={editingQuestion?.question || ''}
                  onChange={e => setEditingQuestion(prev => ({ ...prev, question: e.target.value }))}
                  placeholder="Zadejte text otázky nebo úlohy (můžete použít i HTML formátování, podtržení <u>...</u>, odstavce nebo vzorce $\frac{1}{2}$)..."
                  className="w-full p-3.5 text-xs sm:text-sm font-mono outline-none leading-relaxed bg-white resize-y"
                />
              </div>

              {/* Question Live Preview */}
              {editingQuestion?.question && (
                <div className="p-3 bg-amber-50/50 rounded-xl border border-amber-200 space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-amber-800">
                    <span>Náhled zadání v reálném čase:</span>
                    {!validateLatexSyntax(editingQuestion.question).isValid && (
                      <span className="text-rose-600 normal-case font-bold">
                        ⚠️ {validateLatexSyntax(editingQuestion.question).error}
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-gray-900 leading-snug">
                    <MathRenderer content={editingQuestion.question} />
                  </div>
                </div>
              )}
            </div>

            {/* Optional Question Image / SVG (pod zadáním) */}
            <div className="space-y-2.5 bg-[#FAF7F0] p-4 sm:p-5 rounded-2xl border border-gray-200/80">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                  <ImageIcon size={15} className="text-amber-600" />
                  <span>Grafický podklad / Obrázek k úloze (volitelný – konvertuje se do SVG)</span>
                </label>
                {(editingQuestion?.svgContent || editingQuestion?.imageUrl) && (
                  <button
                    type="button"
                    onClick={() => setEditingQuestion(prev => ({ ...prev, svgContent: '', imageUrl: '' }))}
                    className="text-xs font-bold text-red-600 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={13} />
                    <span>Odebrat obrázek/SVG</span>
                  </button>
                )}
              </div>

              {isUploadingImage ? (
                <div className="border-2 border-dashed border-amber-300 bg-amber-50/70 rounded-2xl p-6 text-center space-y-2 animate-pulse">
                  <div className="w-8 h-8 border-3 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="font-bold text-xs text-amber-900">{conversionMsg || 'Zpracovávám soubor a převádím do SVG...'}</p>
                </div>
              ) : (editingQuestion?.svgContent || editingQuestion?.imageUrl) ? (
                <div className="rounded-xl border border-gray-200 bg-white p-3 flex flex-col items-center justify-center space-y-2.5 shadow-2xs">
                  {editingQuestion?.svgContent ? (
                    <div 
                      className="w-full flex justify-center [&>svg]:max-h-56 [&>svg]:w-auto [&>svg]:max-w-full overflow-hidden p-2 bg-[#FAF7F0] rounded-lg"
                      dangerouslySetInnerHTML={{ __html: sanitizeSvg(editingQuestion.svgContent) }}
                    />
                  ) : sanitizeSafeUrl(editingQuestion?.imageUrl) ? (
                    <img
                      src={sanitizeSafeUrl(editingQuestion.imageUrl)!}
                      alt="Náhled k úloze"
                      className="max-h-52 w-auto max-w-full rounded-lg object-contain border border-gray-100 shadow-2xs"
                    />
                  ) : null}
                  <div className="flex flex-wrap items-center justify-between gap-2 w-full pt-1 border-t border-gray-100">
                    <span className="text-[11px] text-emerald-800 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                      <CorrectCyanIcon size={13} />
                      {editingQuestion?.svgContent ? 'Uloženo jako vektorové SVG (vkládá se přímo do stránky)' : 'Obrázek (URL / data)'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingQuestion(prev => ({ ...prev, svgContent: '', imageUrl: '' }))}
                      className="px-2.5 py-1 bg-red-50 text-red-700 hover:bg-red-100 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                    >
                      Smazat
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row items-center gap-2.5">
                    {/* File Upload Button (PDF, SVG, PNG, JPG, WebP) */}
                    <label className="w-full sm:w-auto px-4 py-2.5 bg-white hover:bg-gray-50 border border-gray-300 rounded-xl text-xs font-bold text-gray-700 flex items-center justify-center gap-2 cursor-pointer shadow-2xs hover:border-black transition-all shrink-0">
                      <Upload size={14} className="text-amber-600" />
                      <span>Nahrát soubor (obrázek / SVG / PDF)</span>
                      <input
                        type="file"
                        accept=".pdf,.svg,.png,.jpg,.jpeg,.webp,image/*,application/pdf"
                        className="hidden"
                        onChange={handleQuestionImageUpload}
                        disabled={isUploadingImage}
                      />
                    </label>

                    <span className="text-xs text-gray-400 font-semibold shrink-0">nebo URL:</span>

                    {/* URL Input */}
                    <div className="flex-1 w-full">
                      <Input
                        type="text"
                        placeholder="https://... nebo /materials/obrazek.svg"
                        value={editingQuestion?.imageUrl || ''}
                        onChange={e => setEditingQuestion(prev => ({ ...prev, imageUrl: e.target.value, svgContent: '' }))}
                        className="rounded-xl h-10 text-xs bg-white"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-gray-400 font-medium">
                    Nahraný soubor (PNG, JPG, WebP, SVG i PDF) se <strong>automaticky převede na SVG</strong> a vloží se přímo do stránky pod zadání otázky, stejně jako studijní materiály.
                  </p>
                </div>
              )}
            </div>

            {/* Options if choice */}
            {editingQuestion?.type === 'choice' && (
              <div className="space-y-3 bg-gray-50/70 p-5 rounded-2xl border border-gray-200/80">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-700 block">
                    4 Možnosti odpovědi (A–D)
                  </label>
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                    Klikněte na písmeno pro označení správné
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

                  {['A', 'B', 'C', 'D'].map((letter, idx) => {
                    const val = (editingQuestion.options && editingQuestion.options[idx]) || '';
                    const isCorrect = Boolean(val && editingQuestion.correctAnswer === val);
                    const hasMath = Boolean(val && (val.includes('$') || val.includes('\\') || val.includes('/') || val.includes('^')));

                    return (
                      <div key={idx} className="space-y-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (val) {
                                setEditingQuestion(prev => ({ ...prev, correctAnswer: val }));
                              }
                            }}
                            className={`w-8 h-8 rounded-xl font-black text-xs flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                              isCorrect
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-white hover:bg-gray-100 text-gray-700 border border-gray-200'
                            }`}
                            title={isCorrect ? 'Označeno jako správná odpověď' : `Klikněte pro nastavení ${letter} jako správné`}
                          >
                            {letter}
                          </button>
                          <Input
                            required
                            value={val}
                            onChange={e => {
                              const newVal = e.target.value;
                              const wasCorrect = editingQuestion.correctAnswer === val;
                              const opts = [...(editingQuestion.options || ['', '', '', ''])];
                              opts[idx] = newVal;
                              setEditingQuestion(prev => ({
                                ...prev,
                                options: opts,
                                ...(wasCorrect ? { correctAnswer: newVal } : {})
                              }));
                            }}
                            placeholder={`Možnost ${letter} (např. $\\frac{1}{2}$ nebo 5)`}
                            className={`rounded-xl h-10 text-xs font-medium flex-1 ${isCorrect ? 'border-emerald-500 bg-emerald-50/40 font-bold text-emerald-950' : 'bg-white'}`}
                          />
                          {isCorrect && (
                            <span className="text-[10px] font-black text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md uppercase tracking-wider shrink-0">
                              Správná
                            </span>
                          )}
                        </div>
                        {hasMath && (
                          <div className="pl-10 text-xs text-gray-700 flex items-center gap-1 font-semibold">
                            <span className="text-[10px] text-gray-400">Náhled:</span>
                            <span className="px-2 py-0.5 bg-white border border-gray-200 rounded-md shadow-2xs">
                              <MathRenderer content={val} inline />
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Visual Picker for correct answer */}
                <div className="pt-3 border-t border-gray-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-gray-800 block">
                      Výběr správné odpovědi z možností (A–D): *
                    </label>
                    <span className="text-[10px] text-gray-400 font-medium">Klikněte na možnost pro označení správné</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {['A', 'B', 'C', 'D'].map((letter, idx) => {
                      const val = (editingQuestion.options && editingQuestion.options[idx])?.trim() || '';
                      const isCorrect = Boolean(val && editingQuestion.correctAnswer === val);

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={!val}
                          onClick={() => {
                            if (val) {
                              setEditingQuestion(prev => ({ ...prev, correctAnswer: val }));
                            }
                          }}
                          className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                            !val 
                              ? 'opacity-40 bg-gray-50 border-dashed border-gray-200 cursor-not-allowed'
                              : isCorrect
                                ? 'bg-emerald-50/90 border-emerald-500 shadow-xs ring-2 ring-emerald-500/20'
                                : 'bg-white border-gray-200 hover:border-gray-400 hover:bg-gray-50'
                          }`}
                        >
                          <span className={`w-7 h-7 rounded-xl text-xs font-black flex items-center justify-center shrink-0 transition-colors ${
                            isCorrect 
                              ? 'bg-emerald-600 text-white shadow-xs' 
                              : 'bg-gray-100 text-gray-700'
                          }`}>
                            {letter}
                          </span>
                          
                          <div className="flex-1 min-w-0 text-sm font-bold text-gray-900 leading-snug">
                            {val ? (
                              <MathRenderer content={val} inline />
                            ) : (
                              <span className="text-xs text-gray-400 italic font-normal">Nevyplněno</span>
                            )}
                          </div>

                          {isCorrect && (
                            <span className="text-[10px] font-black text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-lg uppercase tracking-wider shrink-0 flex items-center gap-1">
                              <CorrectCyanIcon size={14} />
                              <span>Správná</span>
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {editingQuestion.correctAnswer && (
                    <div className="flex items-center gap-2.5 p-3 bg-emerald-50/80 border border-emerald-200 rounded-2xl text-xs text-emerald-950 mt-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 shrink-0">
                        Aktivní správná odpověď:
                      </span>
                      <div className="font-bold text-sm bg-white px-3 py-1 rounded-xl border border-emerald-200 shadow-2xs">
                        <MathRenderer content={editingQuestion.correctAnswer} inline />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Correct Answer input only for 'open' (vepisovací) questions */}
            {editingQuestion?.type === 'open' && (
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700 block mb-1">
                  Správná odpověď (hodnota pro vyhodnocení – např. 1/2 nebo $\frac{1}{2}$ nebo 0,5) *
                </label>
                <Input
                  required
                  value={editingQuestion?.correctAnswer || ''}
                  onChange={e => setEditingQuestion(prev => ({ ...prev, correctAnswer: e.target.value }))}
                  placeholder="Např. 1/2 nebo 36 nebo x=5"
                  className="rounded-xl h-11 font-bold border-emerald-300 focus:border-emerald-600 bg-white"
                />
                {editingQuestion?.correctAnswer && (
                  <div className="text-xs text-emerald-800 flex items-center gap-1 font-semibold pt-0.5">
                    <span className="text-[10px] text-gray-400">Náhled odpovědi:</span>
                    <span className="px-2 py-0.5 bg-emerald-50 border border-emerald-200 rounded-md">
                      <MathRenderer content={editingQuestion.correctAnswer} inline />
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Vzorové řešení pro kontrolu (jen pro self_check) */}
            {editingQuestion?.type === 'self_check' && (
              <div className="space-y-4 bg-amber-50/60 p-5 rounded-2xl border border-amber-200/90">
                <div>
                  <h5 className="font-bold text-sm text-gray-900 flex items-center gap-2">
                    <Eye size={16} className="text-amber-600" />
                    Vzorové řešení pro kontrolu (Self check)
                  </h5>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Obrázek nebo textové kroky konstrukce, které se studentovi odhalí po kliknutí na tlačítko pro kontrolu.
                  </p>
                </div>

                {/* Upload vzorového obrázku řešení */}
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1.5">
                    Obrázek / nákres správného řešení (vektorové SVG, PDF, PNG, JPG)
                  </label>
                  {editingQuestion?.solutionSvgContent || editingQuestion?.solutionImageUrl ? (
                    <div className="relative border border-amber-200 rounded-xl p-3 bg-white flex flex-col items-center justify-center space-y-2.5 shadow-2xs">
                      {editingQuestion?.solutionSvgContent ? (
                        <div 
                          className="w-full flex justify-center [&>svg]:max-h-56 [&>svg]:w-auto [&>svg]:max-w-full overflow-hidden p-2 bg-[#FAF7F0] rounded-lg"
                          dangerouslySetInnerHTML={{ __html: sanitizeSvg(editingQuestion.solutionSvgContent) }}
                        />
                      ) : sanitizeSafeUrl(editingQuestion?.solutionImageUrl) ? (
                        <img
                          src={sanitizeSafeUrl(editingQuestion.solutionImageUrl)!}
                          alt="Náhled vzorového řešení"
                          className="max-h-52 w-auto max-w-full rounded-lg object-contain border border-gray-100 shadow-2xs"
                        />
                      ) : null}
                      <div className="flex flex-wrap items-center justify-between gap-2 w-full pt-1 border-t border-gray-100">
                        <span className="text-[11px] text-emerald-800 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                          <CorrectCyanIcon size={13} />
                          {editingQuestion?.solutionSvgContent ? 'Vzorové řešení uloženo jako vektorové SVG' : 'Obrázek řešení (URL / data)'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingQuestion(prev => ({ ...prev, solutionSvgContent: '', solutionImageUrl: '' }))}
                          className="px-2.5 py-1 bg-red-50 text-red-700 hover:bg-red-100 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                        >
                          Smazat
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex flex-col sm:flex-row items-center gap-2.5">
                        <label className={`cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-amber-300 hover:border-amber-500 bg-white hover:bg-amber-50/50 text-amber-900 text-xs font-bold transition-all shadow-2xs shrink-0 ${isUploadingSolutionImage ? 'opacity-60 pointer-events-none' : ''}`}>
                          <input
                            type="file"
                            accept=".svg,.pdf,.png,.jpg,.jpeg,.webp"
                            className="hidden"
                            onChange={handleQuestionSolutionFileDrop}
                            disabled={isUploadingSolutionImage}
                          />
                          <Upload size={14} className="text-amber-600" />
                          <span>{isUploadingSolutionImage ? (solutionConversionMsg || 'Zpracovávám...') : 'Nahrát vzorový obrázek / PDF'}</span>
                        </label>
                        <div className="flex-1 w-full">
                          <Input
                            type="text"
                            placeholder="Nebo zadejte URL odkaz na obrázek řešení..."
                            value={editingQuestion?.solutionImageUrl || ''}
                            onChange={e => setEditingQuestion(prev => ({ ...prev, solutionImageUrl: e.target.value, solutionSvgContent: '' }))}
                            className="rounded-xl h-10 text-xs bg-white border-amber-200"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Case-sensitive switch */}
            {editingQuestion?.type === 'open' && (
              <div className="p-3.5 rounded-xl border border-gray-200 bg-gray-50/70 hover:bg-gray-50 transition-colors">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(editingQuestion?.caseSensitive)}
                    onChange={e => setEditingQuestion(prev => prev ? ({ ...prev, caseSensitive: e.target.checked }) : null)}
                    className="mt-0.5 w-4 h-4 rounded border-gray-300 text-violet-600 focus:ring-violet-500 accent-violet-600 cursor-pointer shrink-0"
                  />
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                      <span>Rozlišovat velká a malá písmena (Case-sensitive)</span>
                      <span className="px-1.5 py-0.2 rounded font-black text-[9px] bg-violet-100 text-violet-800 border border-violet-200">Aa</span>
                    </div>
                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      Při zapnutí musí student zadat přesnou shodu velkých a malých písmen (např. u vlastních jmen nebo pravopisu). Ve výchozím stavu je kontrola volná bez ohledu na velikost písmen.
                    </p>
                  </div>
                </label>
              </div>
            )}

            {/* Student hint (takes full width, difficulty removed) */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-700 block mb-1">Nápověda pro studenta (volitelná)</label>
              <Input
                value={editingQuestion?.hint || ''}
                onChange={e => setEditingQuestion(prev => ({ ...prev, hint: e.target.value }))}
                placeholder="Drobná rada při zaseknutí..."
                className="rounded-xl h-11 text-xs"
              />
              {editingQuestion?.hint && (
                <div className="text-xs text-gray-700 flex items-center gap-1 font-medium pt-0.5">
                  <span className="text-[10px] text-gray-400">Náhled nápovědy:</span>
                  <span className="px-2 py-0.5 bg-amber-50 border border-amber-200/80 rounded-md">
                    <MathRenderer content={editingQuestion.hint} inline />
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-700 block">Vysvětlení a postup řešení (volitelné)</label>
                <span className="text-[11px] text-gray-400">Zobrazí se studentovi po odevzdání</span>
              </div>
              <textarea
                rows={2}
                value={editingQuestion?.explanation || ''}
                onChange={e => setEditingQuestion(prev => ({ ...prev, explanation: e.target.value }))}
                placeholder="Zobrazí se studentovi po odevzdání odpovědi..."
                className="w-full rounded-xl border border-gray-200 p-3 text-xs focus:border-black outline-none font-medium leading-snug bg-white"
              />
              {editingQuestion?.explanation && (
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-1 text-xs">
                  <span className="font-bold text-gray-600 block">Náhled vysvětlení:</span>
                  <MathRenderer content={editingQuestion.explanation} />
                </div>
              )}
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsQuestionModalOpen(false)} className="rounded-xl">
                Zrušit
              </Button>
              <Button type="submit" className="rounded-xl bg-[#1E1B18] text-white font-bold">
                Uložit otázku
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------- */}
      {/* MODAL 4A: EXCEL IMPORT - PROCVIČOVÁNÍ                          */}
      {/* ------------------------------------------------------------- */}
      <Dialog open={isPracticeModalOpen} onOpenChange={(open) => {
        setIsPracticeModalOpen(open);
        if (!open) {
          setPracticeFile(null);
          setPracticeParsed(null);
          setPracticeStats(null);
        }
      }}>
        <DialogContent className="rounded-3xl p-6 sm:p-8 w-full sm:max-w-2xl bg-white shadow-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-2xl font-display font-black text-[#1E1B18] flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-[#B80053]/10 text-[#B80053] flex items-center justify-center">
                <Upload size={20} />
              </div>
              <span>Import úloh do procvičování</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-5 py-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-pink-50/60 rounded-2xl border border-pink-100 text-xs">
              <span className="text-gray-700 font-medium">
                Importujte otázky (výběr ze 4 možností i volná odpověď) s automatickou deduplikací a sloupcem Obtížnost (Lehká / Střední / Těžká).
              </span>
              <button
                type="button"
                onClick={handleDownloadPracticeTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-[#B80053] border border-pink-200 hover:bg-pink-100 font-bold rounded-xl shrink-0 transition-colors cursor-pointer"
              >
                <FileSpreadsheet size={14} />
                <span>Stáhnout šablonu (.xlsx)</span>
              </button>
            </div>

            {/* Dropzone */}
            {!practiceStats && (
              <div className="border-2 border-dashed border-gray-200 rounded-2xl p-6 text-center hover:border-black transition-colors">
                <Upload size={32} className="mx-auto text-gray-400 mb-2" />
                <input
                  type="file"
                  accept=".xlsx, .xls"
                  onChange={handlePracticeFileChange}
                  className="hidden"
                  id="practice-excel-input"
                  disabled={isImportingPractice}
                />
                <label 
                  htmlFor="practice-excel-input" 
                  className="inline-block px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl font-bold text-xs cursor-pointer transition-colors"
                >
                  Vybrat soubor Excel (.xlsx) pro procvičování
                </label>
                {practiceFile && (
                  <p className="text-xs font-bold text-emerald-700 mt-2 truncate">
                    Vybráno: {practiceFile.name}
                  </p>
                )}
              </div>
            )}

            {/* Validation / Parsing preview */}
            {practiceParsed && !practiceStats && (
              <div className="space-y-3">
                <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100 text-xs space-y-1.5 text-emerald-950 font-medium">
                  <div className="font-bold text-sm text-emerald-900 flex items-center gap-1.5">
                    <CorrectCyanIcon size={16} /> Soubor zkontrolován
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                    <div className="bg-white p-2 rounded-xl shadow-xs border border-emerald-100">
                      <div className="text-lg font-black text-emerald-800">{practiceParsed.validRows.length}</div>
                      <div className="text-[10px] text-gray-500 uppercase font-bold">Platných otázek</div>
                    </div>
                    <div className="bg-white p-2 rounded-xl shadow-xs border border-emerald-100">
                      <div className="text-lg font-black text-gray-800">{practiceParsed.topicsFound.length}</div>
                      <div className="text-[10px] text-gray-500 uppercase font-bold">Témat</div>
                    </div>
                    <div className="bg-white p-2 rounded-xl shadow-xs border border-emerald-100">
                      <div className="text-lg font-black text-gray-800">{practiceParsed.subtopicsFound.length}</div>
                      <div className="text-[10px] text-gray-500 uppercase font-bold">Podtémat</div>
                    </div>
                  </div>
                </div>

                {practiceParsed.invalidRows.length > 0 && (
                  <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 text-xs space-y-2 text-amber-950">
                    <div className="font-bold text-amber-900 flex items-center gap-1.5">
                      <AlertCircle size={15} /> Neplatné řádky ({practiceParsed.invalidRows.length} z {practiceParsed.totalRows}):
                    </div>
                    <p className="text-[11px] text-amber-800">
                      Tyto řádky nebudou importovány. Můžete soubor opravit a nahrát znovu, nebo pokračovat s platnými řádky.
                    </p>
                    <ul className="list-disc pl-4 space-y-1 max-h-32 overflow-y-auto text-[11px]">
                      {practiceParsed.invalidRows.map((inv, idx) => (
                        <li key={idx}>
                          <strong>Řádek {inv.rowNumber}:</strong> {inv.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Importing indicator */}
            {isImportingPractice && (
              <div className="p-5 bg-blue-50 rounded-2xl border border-blue-100 text-center space-y-2">
                <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs font-bold text-blue-900">{practiceProgressMsg || 'Probíhá import do databáze...'}</p>
                <p className="text-[11px] text-blue-700">Kontroluji a vynechávám případné duplikáty...</p>
              </div>
            )}

            {/* Final Statistics Report */}
            {practiceStats && (
              <div className="p-5 bg-emerald-50 rounded-2xl border border-emerald-200 space-y-3">
                <div className="flex items-center gap-2 text-emerald-900 font-black text-base">
                  <CorrectCyanIcon size={20} />
                  <span>Import procvičování byl úspěšně dokončen!</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-center text-xs">
                  <div className="bg-white p-3 rounded-xl border border-emerald-100 shadow-xs">
                    <div className="text-2xl font-black text-emerald-700">{practiceStats.importedQuestions}</div>
                    <div className="text-[10px] text-gray-500 uppercase font-bold mt-0.5">Naimportováno úloh</div>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-emerald-100 shadow-xs">
                    <div className="text-2xl font-black text-gray-500">{practiceStats.skippedDuplicates}</div>
                    <div className="text-[10px] text-gray-500 uppercase font-bold mt-0.5">Přeskočeno duplikátů</div>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-emerald-100 shadow-xs">
                    <div className="text-2xl font-black text-gray-800">{practiceStats.topicsCreated}</div>
                    <div className="text-[10px] text-gray-500 uppercase font-bold mt-0.5">Nových témat</div>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-emerald-100 shadow-xs">
                    <div className="text-2xl font-black text-gray-800">{practiceStats.subtopicsCreated}</div>
                    <div className="text-[10px] text-gray-500 uppercase font-bold mt-0.5">Nových podtémat</div>
                  </div>
                </div>

                {practiceStats.errors.length > 0 && (
                  <div className="p-3 bg-red-50 rounded-xl border border-red-100 text-xs text-red-900 space-y-1">
                    <div className="font-bold">Varování během ukládání:</div>
                    <ul className="list-disc pl-4 text-[11px] space-y-0.5">
                      {practiceStats.errors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <DialogFooter className="pt-2">
              {practiceStats ? (
                <Button 
                  onClick={() => {
                    setIsPracticeModalOpen(false);
                    setPracticeFile(null);
                    setPracticeParsed(null);
                    setPracticeStats(null);
                  }}
                  className="rounded-xl bg-[#1E1B18] text-white font-bold w-full sm:w-auto"
                >
                  Hotovo
                </Button>
              ) : (
                <>
                  <Button 
                    type="button" 
                    variant="outline" 
                    onClick={() => setIsPracticeModalOpen(false)} 
                    disabled={isImportingPractice}
                    className="rounded-xl"
                  >
                    Zrušit
                  </Button>
                  <Button 
                    onClick={handleExecutePracticeImport}
                    disabled={!practiceParsed || practiceParsed.validRows.length === 0 || isImportingPractice}
                    className="rounded-xl bg-[#B80053] hover:bg-[#9a0045] text-white font-bold"
                  >
                    {isImportingPractice ? 'Importuji...' : `Potvrdit a importovat (${practiceParsed?.validRows.length || 0} úloh)`}
                  </Button>
                </>
              )}
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------- */}
      {/* MODAL 4B: EXCEL IMPORT - STUDIUM (KROKY)                       */}
      {/* ------------------------------------------------------------- */}
      <Dialog open={isStudyModalOpen} onOpenChange={(open) => {
        setIsStudyModalOpen(open);
        if (!open) {
          setStudyFile(null);
          setStudyParsed(null);
          setStudyStats(null);
        }
      }}>
        <DialogContent className="rounded-3xl p-6 sm:p-8 w-full sm:max-w-2xl bg-white shadow-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-2xl font-display font-black text-[#1E1B18] flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-[#0F5238]/10 text-[#0F5238] flex items-center justify-center">
                <MaterialYellowIcon size={22} />
              </div>
              <span>Import teorie a kroků výkladu (Studovat)</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-5 py-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-emerald-50/60 rounded-2xl border border-emerald-100 text-xs">
              <span className="text-gray-700 font-medium">
                Importujte teoretický výklad podtémat i krokový výklad s ověřovacími otázkami a tipy lektora.
              </span>
              <button
                type="button"
                onClick={handleDownloadStudyTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-[#0F5238] border border-emerald-200 hover:bg-emerald-100 font-bold rounded-xl shrink-0 transition-colors cursor-pointer"
              >
                <FileSpreadsheet size={14} />
                <span>Stáhnout šablonu (.xlsx)</span>
              </button>
            </div>

            {/* Dropzone */}
            {!studyStats && (
              <div className="border-2 border-dashed border-gray-200 rounded-2xl p-6 text-center hover:border-black transition-colors">
                <Upload size={32} className="mx-auto text-gray-400 mb-2" />
                <input
                  type="file"
                  accept=".xlsx, .xls"
                  onChange={handleStudyFileChange}
                  className="hidden"
                  id="study-excel-input"
                  disabled={isImportingStudy}
                />
                <label 
                  htmlFor="study-excel-input" 
                  className="inline-block px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl font-bold text-xs cursor-pointer transition-colors"
                >
                  Vybrat soubor Excel (.xlsx) pro studium
                </label>
                {studyFile && (
                  <p className="text-xs font-bold text-emerald-700 mt-2 truncate">
                    Vybráno: {studyFile.name}
                  </p>
                )}
              </div>
            )}

            {/* Validation / Parsing preview */}
            {studyParsed && !studyStats && (
              <div className="space-y-3">
                <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100 text-xs space-y-1.5 text-emerald-950 font-medium">
                  <div className="font-bold text-sm text-emerald-900 flex items-center gap-1.5">
                    <CorrectCyanIcon size={16} /> Soubor zkontrolován
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-center">
                    <div className="bg-white p-2 rounded-xl shadow-xs border border-emerald-100">
                      <div className="text-lg font-black text-emerald-800">{studyParsed.stepsFound}</div>
                      <div className="text-[10px] text-gray-500 uppercase font-bold">Platných kroků</div>
                    </div>
                    <div className="bg-white p-2 rounded-xl shadow-xs border border-emerald-100">
                      <div className="text-lg font-black text-emerald-800">{studyParsed.theoriesFound}</div>
                      <div className="text-[10px] text-gray-500 uppercase font-bold">Teoretických výkladů</div>
                    </div>
                    <div className="bg-white p-2 rounded-xl shadow-xs border border-emerald-100">
                      <div className="text-lg font-black text-gray-800">{studyParsed.topicsFound.length}</div>
                      <div className="text-[10px] text-gray-500 uppercase font-bold">Témat</div>
                    </div>
                    <div className="bg-white p-2 rounded-xl shadow-xs border border-emerald-100">
                      <div className="text-lg font-black text-gray-800">{studyParsed.subtopicsFound.length}</div>
                      <div className="text-[10px] text-gray-500 uppercase font-bold">Podtémat</div>
                    </div>
                  </div>
                </div>

                {studyParsed.invalidRows.length > 0 && (
                  <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 text-xs space-y-2 text-amber-950">
                    <div className="font-bold text-amber-900 flex items-center gap-1.5">
                      <AlertCircle size={15} /> Neplatné řádky ({studyParsed.invalidRows.length} z {studyParsed.totalRows}):
                    </div>
                    <p className="text-[11px] text-amber-800">
                      Tyto řádky nebudou importovány. Můžete soubor opravit a nahrát znovu, nebo pokračovat s platnými řádky.
                    </p>
                    <ul className="list-disc pl-4 space-y-1 max-h-32 overflow-y-auto text-[11px]">
                      {studyParsed.invalidRows.map((inv, idx) => (
                        <li key={idx}>
                          <strong>Řádek {inv.rowNumber}:</strong> {inv.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Importing indicator */}
            {isImportingStudy && (
              <div className="p-5 bg-blue-50 rounded-2xl border border-blue-100 text-center space-y-2">
                <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs font-bold text-blue-900">{studyProgressMsg || 'Probíhá import do databáze...'}</p>
                <p className="text-[11px] text-blue-700">Kontroluji a vynechávám případné duplikáty kroků...</p>
              </div>
            )}

            {/* Final Statistics Report */}
            {studyStats && (
              <div className="p-5 bg-emerald-50 rounded-2xl border border-emerald-200 space-y-3">
                <div className="flex items-center gap-2 text-emerald-900 font-black text-base">
                  <CorrectCyanIcon size={20} />
                  <span>Import studia byl úspěšně dokončen!</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1 text-center text-xs">
                  <div className="bg-white p-3 rounded-xl border border-emerald-100 shadow-xs">
                    <div className="text-2xl font-black text-emerald-700">{studyStats.importedSteps}</div>
                    <div className="text-[10px] text-gray-500 uppercase font-bold mt-0.5">Naimportováno kroků</div>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-emerald-100 shadow-xs">
                    <div className="text-2xl font-black text-emerald-700">{studyStats.theoriesUpdated}</div>
                    <div className="text-[10px] text-gray-500 uppercase font-bold mt-0.5">Uloženo výkladů</div>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-emerald-100 shadow-xs">
                    <div className="text-2xl font-black text-gray-500">{studyStats.skippedDuplicates}</div>
                    <div className="text-[10px] text-gray-500 uppercase font-bold mt-0.5">Přeskočeno duplikátů</div>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-emerald-100 shadow-xs">
                    <div className="text-2xl font-black text-gray-800">{studyStats.subtopicsUpdated}</div>
                    <div className="text-[10px] text-gray-500 uppercase font-bold mt-0.5">Doplněno podtémat</div>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-emerald-100 shadow-xs">
                    <div className="text-2xl font-black text-gray-800">{studyStats.topicsCreated + studyStats.subtopicsCreated}</div>
                    <div className="text-[10px] text-gray-500 uppercase font-bold mt-0.5">Nových témat / podtémat</div>
                  </div>
                </div>

                {studyStats.errors.length > 0 && (
                  <div className="p-3 bg-red-50 rounded-xl border border-red-100 text-xs text-red-900 space-y-1">
                    <div className="font-bold">Varování během ukládání:</div>
                    <ul className="list-disc pl-4 text-[11px] space-y-0.5">
                      {studyStats.errors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <DialogFooter className="pt-2">
              {studyStats ? (
                <Button 
                  onClick={() => {
                    setIsStudyModalOpen(false);
                    setStudyFile(null);
                    setStudyParsed(null);
                    setStudyStats(null);
                  }}
                  className="rounded-xl bg-[#1E1B18] text-white font-bold w-full sm:w-auto"
                >
                  Hotovo
                </Button>
              ) : (
                <>
                  <Button 
                    type="button" 
                    variant="outline" 
                    onClick={() => setIsStudyModalOpen(false)} 
                    disabled={isImportingStudy}
                    className="rounded-xl"
                  >
                    Zrušit
                  </Button>
                  <Button 
                    onClick={handleExecuteStudyImport}
                    disabled={!studyParsed || studyParsed.validRows.length === 0 || isImportingStudy}
                    className="rounded-xl bg-[#0F5238] hover:bg-[#0b3c29] text-white font-bold"
                  >
                    {isImportingStudy
                      ? 'Importuji...'
                      : `Potvrdit a importovat (${studyParsed?.validRows.length || 0} řádků)`}
                  </Button>
                </>
              )}
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL 6: DELETE CONFIRMATION DIALOG */}
      <Dialog 
        open={deleteConfirm.isOpen} 
        onOpenChange={(open) => {
          if (!open && !isDeleting) {
            setDeleteConfirm(prev => ({ ...prev, isOpen: false }));
          }
        }}
      >
        <DialogContent className="rounded-[2.5rem] p-6 sm:p-8 border-none shadow-2xl max-w-md bg-white">
          <div className="space-y-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center shrink-0 shadow-inner">
                <AlertTriangle size={24} />
              </div>
              <div className="space-y-1">
                <DialogTitle className="text-xl font-display font-black text-[#1E1B18]">
                  {deleteConfirm.type === 'topic' && 'Smazat téma?'}
                  {deleteConfirm.type === 'subtopic' && 'Smazat podtéma?'}
                  {deleteConfirm.type === 'question' && 'Smazat otázku?'}
                  {deleteConfirm.type === 'questions-bulk' && 'Smazat označené otázky?'}
                </DialogTitle>
                <p className="text-xs text-gray-500 font-medium">
                  Tato akce je nevratná a data budou trvale odstraněna.
                </p>
              </div>
            </div>

            <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100 space-y-2">
              <p className="text-xs font-bold text-gray-700 leading-snug">
                Položka: <span className="text-[#1E1B18] font-black">"{deleteConfirm.title}"</span>
              </p>
              {deleteConfirm.previewItems && deleteConfirm.previewItems.length > 0 && (
                <div className="pt-1 space-y-1">
                  <div className="text-[11px] font-bold text-gray-500">Ukázka označených otázek:</div>
                  <ul className="list-disc pl-4 text-[11px] text-gray-700 space-y-0.5 max-h-32 overflow-y-auto">
                    {deleteConfirm.previewItems.map((item, idx) => (
                      <li key={idx} className="truncate">{item}</li>
                    ))}
                    {(deleteConfirm.ids?.length || 0) > deleteConfirm.previewItems.length && (
                      <li className="text-gray-400 italic list-none pt-0.5">
                        … a dalších {(deleteConfirm.ids?.length || 0) - deleteConfirm.previewItems.length} otázek
                      </li>
                    )}
                  </ul>
                </div>
              )}
              {deleteConfirm.details && (
                <p className="text-[11px] text-red-600 font-semibold leading-relaxed">
                  ⚠️ {deleteConfirm.details}
                </p>
              )}
            </div>

            <DialogFooter className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteConfirm(prev => ({ ...prev, isOpen: false }))}
                disabled={isDeleting}
                className="rounded-xl border-gray-200 hover:bg-gray-50 font-bold text-xs h-10 px-4 cursor-pointer"
              >
                Zrušit
              </Button>
              <Button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs h-10 px-5 flex items-center gap-1.5 shadow-md cursor-pointer transition-transform active:scale-95"
              >
                {isDeleting ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Mazání...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={14} />
                    <span>Smazat</span>
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
