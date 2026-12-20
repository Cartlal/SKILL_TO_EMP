/**
 * Which library topics teach each kit skill, best match first. Hand-checked against the 381 topic titles:
 * word matching alone links "Networking basics" to relationship building and "Process mapping" to word
 * processing, so the links are written down here instead.
 * The first topic is the direct match; later ones help but cover the skill only in part.
 * A skill with no direct topic (Pandas, Ticketing tools) points at the nearest ones.
 */
export const SKILL_TOPICS: Record<string, string[]> = {
  S01: ['one-general-purpose-language-for-example-python-java-c-or-javascript', 'python-or-r-for-analysis', 'programming-logic-algorithms-and-data-structures'],
  S02: ['web-fundamentals-html-css-javascript-and-browser-behaviour', 'one-general-purpose-language-for-example-python-java-c-or-javascript', 'front-end-development-react-angular-vue-or-similar'],
  S03: ['web-fundamentals-html-css-javascript-and-browser-behaviour', 'ui-engineering-and-accessibility', 'front-end-development-react-angular-vue-or-similar'],
  S04: ['git-version-control-branching-and-collaboration', 'git-platforms-and-issue-trackers', 'use-version-control-or-an-equivalent-change-tracking-method', 'portfolio-github-case-studies-and-project-demonstrations'],
  S05: ['databases-sql-data-modelling-and-transactions', 'sql-and-spreadsheet-analysis', 'sql-clients-and-database-tools'],
  S06: ['programming-logic-algorithms-and-data-structures', 'data-structures-algorithmic-complexity-and-problem-solving', 'discrete-mathematics-and-logic'],
  S07: ['debugging-testing-and-code-quality', 'ides-terminals-and-debugging-tools', 'problem-solving-frameworks-and-root-cause-analysis'],
  S08: ['apis-http-json-and-authentication-concepts', 'back-end-development-node-js-java-python-net-go-or-similar', 'full-stack-application-development'],
  S09: ['quality-assurance-manual-testing-and-test-automation', 'debugging-testing-and-code-quality', 'software-development-life-cycle'],
  S10: ['spreadsheets-formulas-sorting-filtering-charts-and-pivot-tables', 'sql-and-spreadsheet-analysis', 'documents-spreadsheets-slides-and-calendars'],
  S11: ['probability-statistics-and-distributions', 'sampling-correlation-and-causation', 'hypothesis-testing-and-uncertainty', 'numeracy-arithmetic-percentages-ratios-averages-and-estimation'],
  S12: ['data-cleaning-and-validation', 'python-or-r-for-analysis', 'data-engineering-pipelines-and-data-warehouses'],
  S13: ['data-visualisation-and-storytelling-with-data', 'bi-and-data-visualisation-tools', 'interpreting-charts-without-misleading-conclusions', 'data-analytics-business-intelligence-and-dashboards'],
  S14: ['python-or-r-for-analysis', 'data-cleaning-and-validation', 'data-analytics-business-intelligence-and-dashboards'],
  S15: ['artificial-intelligence-and-machine-learning', 'linear-algebra-foundations-for-computing-and-ai', 'mlops-and-responsible-ai', 'generative-ai-language-models-prompting-and-evaluation'],
  S16: ['clear-written-communication', 'writing-clearly-grammar-spelling-punctuation-structure-and-editing', 'email-messaging-and-workplace-etiquette', 'technical-writing-documentation-and-report-writing', 'business-writing-proposals-and-presentations'],
  S17: ['storytelling-and-explaining-complex-ideas-simply', 'presentations-and-public-speaking', 'professional-spoken-communication', 'documentation-and-technical-communication'],
  S18: ['teamwork-and-collaboration', 'work-in-a-team-with-defined-responsibilities', 'giving-and-receiving-feedback', 'conflict-resolution-and-difficult-conversations'],
  S19: ['time-management-and-prioritisation', 'planning-a-week-and-managing-competing-priorities', 'personal-organisation-and-task-management', 'goal-setting-and-execution'],
  S20: ['networking-ip-dns-routing-ports-and-protocols', 'cybersecurity-networking-defensive-security-risk-and-incident-response', 'technical-support-systems-administration-and-it-operations'],
  S21: ['windows-linux-and-macos-fundamentals', 'command-line-and-shell-basics', 'operating-systems-processes-memory-files-and-concurrency'],
  S22: ['cloud-computing-aws-azure-google-cloud', 'cloud-platforms-and-deployment-tools', 'deployment-hosting-monitoring-and-maintenance', 'devops-ci-cd-containers-and-orchestration'],
  S23: ['basic-troubleshooting-and-technical-support', 'technical-support-systems-administration-and-it-operations', 'problem-solving-frameworks-and-root-cause-analysis'],
  S24: ['customer-service-and-customer-success', 'customer-support-service-recovery-and-retention', 'understanding-customer-needs-and-pain-points', 'conflict-resolution-and-difficult-conversations'],
  S25: ['crm-erp-and-help-desk-platforms', 'task-boards-and-project-management-tools', 'crm-tools-and-customer-records'],
  S26: ['requirements-gathering-and-software-design', 'asking-good-questions-and-clarifying-requirements', 'business-analysis-and-process-mapping', 'managing-ambiguity-and-changing-requirements'],
  S27: ['business-analysis-and-process-mapping', 'systems-thinking-understanding-how-parts-affect-a-whole', 'enterprise-software-erp-crm-and-business-process-systems'],
  S28: ['back-end-development-node-js-java-python-net-go-or-similar', 'apis-http-json-and-authentication-concepts', 'databases-sql-data-modelling-and-transactions', 'full-stack-application-development'],
  S29: ['front-end-development-react-angular-vue-or-similar', 'web-fundamentals-html-css-javascript-and-browser-behaviour', 'ui-engineering-and-accessibility', 'ux-research-and-interaction-design'],
  S30: ['quality-assurance-manual-testing-and-test-automation', 'debugging-testing-and-code-quality', 'attention-to-detail'],
  S31: ['attention-to-detail', 'reading-comprehension-articles-reports-manuals-contracts-and-instructions', 'quality-assurance-manual-testing-and-test-automation'],
  S32: ['problem-solving-frameworks-and-root-cause-analysis', 'demonstrating-problem-solving-step-by-step', 'logical-reasoning-pattern-recognition-and-analytical-thinking', 'initiative-and-proactive-problem-solving']
};

/** How much each topic in a skill's list counts: the direct match fully, later ones less. */
export const topicWeight = (rank: number) => [1, 0.7, 0.5][rank] ?? 0.4;
