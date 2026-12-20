# Questions inside lesson videos

Students watch a lesson; at set times the video pauses and asks a multiple choice question about the topic. They answer, see the right option with the reason, and the video carries on. Admins control it all.

## Where the data comes from
- Videos: copied from the portal's topic database (`SKILLBRIDGE_MONGO_URI`, read only) into this app's `learningtopics.videos` by `npm run import:videos`. 381 topics, 1,143 videos. Safe to re-run.
- Questions: `videoquestions` (text, 4 options, correct index, explanation, time in seconds, on/off, source `ai` or `admin`). Answers: `videoanswers` (first answer per learner and question). Switches: `videoswitches` (`global` or a video id).

## Student
`/learner/learn`: pick a topic, play. The page watches the YouTube player clock; at the question time it pauses and shows the question over the video. Only the first answer counts. A question the learner skipped past by seeking is not forced; an "Answer N skipped" button appears. The right answer is never sent to the browser until after the learner answers.

## Admin
`/admin/video-questions`: per topic and video you can edit the wording, options, right answer, explanation and time (mm:ss); turn a question, a video, or everything on or off; add a question; ask the model to write 3 for an empty video or replace one question; see how many learners answered and got it right.

## Pre-generation
`npm run videos:generate -- --limit 10 --per-topic 1` writes 5 questions per video from its captions, at the moments each idea is explained (title only when a video has no captions). Videos that already have questions are skipped. Each video is one model call.

## Limits to know
- The model sees only the topic and the video title, not the video. Questions test the topic's core ideas; they do not quote the video, and their times are spread evenly, not tied to what is said at that moment. An admin who wants a question exactly after a point in the video sets the time by hand.
- Editing a question's text, options or answer marks it as written by an admin. Replacing a question deletes the answers given to the old one.
- Strings for this feature are in English only; Kannada and Hindi fall back to English.
- Completing a video question does not change a skill level or complete a topic; topic completion is still the timed written check.
