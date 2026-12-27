from enum import StrEnum


class Skill(StrEnum):
    LISTENING = "listening"
    READING = "reading"
    WRITING = "writing"
    SPEAKING = "speaking"


class TestMode(StrEnum):
    ACADEMIC = "academic"
    GENERAL = "general"


class ListeningQuestionType(StrEnum):
    MULTIPLE_CHOICE = "multiple_choice"
    MATCHING = "matching"
    PLAN_MAP_DIAGRAM_LABELLING = "plan_map_diagram_labelling"
    FORM_NOTE_TABLE_FLOWCHART_COMPLETION = "form_note_table_flowchart_completion"
    SENTENCE_COMPLETION = "sentence_completion"
    SHORT_ANSWER = "short_answer"


class ReadingQuestionType(StrEnum):
    MULTIPLE_CHOICE = "multiple_choice"
    IDENTIFYING_INFORMATION = "identifying_information"
    IDENTIFYING_WRITER_VIEWS = "identifying_writer_views"
    MATCHING_INFORMATION = "matching_information"
    MATCHING_HEADINGS = "matching_headings"
    MATCHING_FEATURES = "matching_features"
    MATCHING_SENTENCE_ENDINGS = "matching_sentence_endings"
    SENTENCE_COMPLETION = "sentence_completion"
    SUMMARY_NOTE_TABLE_FLOWCHART_COMPLETION = "summary_note_table_flowchart_completion"
    DIAGRAM_LABEL_COMPLETION = "diagram_label_completion"
    SHORT_ANSWER = "short_answer"


class ChartType(StrEnum):
    LINE_GRAPH = "line_graph"
    BAR_CHART = "bar_chart"
    PIE_CHART = "pie_chart"
    TABLE = "table"
    PROCESS_DIAGRAM = "process_diagram"
    MAP = "map"
    MIXED = "mixed"


class EssayType(StrEnum):
    OPINION = "opinion"
    DISCUSSION = "discussion"
    ADVANTAGES_DISADVANTAGES = "advantages_disadvantages"
    PROBLEM_SOLUTION = "problem_solution"
    TWO_PART = "two_part"


LISTENING_QUESTION_TYPES = tuple(item.value for item in ListeningQuestionType)
READING_QUESTION_TYPES = tuple(item.value for item in ReadingQuestionType)
