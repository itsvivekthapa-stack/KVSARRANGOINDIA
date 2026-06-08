## Goal

Hello level, again, the things you had fixed, the scheduling system is currently not working. Nothing even working. I guess you only made the UI, not the database of it  
Hello Lovable,

One additional request regarding the Excel file: please do not only read the first sheet/tab. The workbook contains multiple tabs and important information is distributed across them. Please review every relevant sheet before importing data. Teacher assignments, class teachers, co-class teachers, subject mappings, class distribution, teacher-wise schedules, class-wise schedules, and lab information may exist in different tabs. The goal is to build the database using the complete workbook, not a single sheet. If any tab appears unclear or conflicts with another tab, please explain your interpretation before importing so we avoid incorrect data entering the system.

Please review every sheet in the Excel file, not just the first sheet.

Use the Excel as the source of truth.

Validate teacher names, class teachers, co-class teachers, subject assignments, lab assignments, and timetable relationships before updating the database.

If any sheet structure is unclear, explain your interpretation before importing.

Make the app reliable for real school use: scheduling must either genuinely work end-to-end or be clearly marked beta, timetable data must come from the uploaded Excel, and the arrangement generator must show real substitute teachers instead of subject labels.

## What I found before planning

- The workbook has these usable source-of-truth tabs: `CLASS TEACHERS AND CO-CLASS TEA`, `CLASS DISTRIBUTION`, `TEACHERWISE`, `CLASSWISE`, `SUBJECT TEACHERS`, and `LAB TT`.
- The current student-side database policy hides future `scheduled` rows from public users, so the student page cannot fetch upcoming arrangements for countdown. That is a real scheduling bug.
- Current teacher data includes merged records from the Excel such as `MS. MANIDHI/ MS. SHAHEEN` and `MS. SULEKHA SHARMA/ MS. CHANCHAL`, which explains the combined-name issue.
- Current class-label formatting expands codes like `VE` into `Value Education`, which is why the generated arrangement sheet can look too subject-heavy instead of teacher-focused.

## Implementation plan

### 1. Rebuild scheduling end-to-end

- Update the database policy/function workflow so:
  - Admin scheduled uploads are saved with `status = scheduled` and `scheduled_publish_at`.
  - Admins can always see scheduled items in Manage Arrangements.
  - Students can see upcoming schedule metadata for countdown without exposing the file early.
  - Due scheduled arrangements become visible/published reliably.
- Add a safer app-side publishing flow:
  - Force-run the publish function after upload, on admin arrangements load, on student load, and when countdown reaches zero.
  - Show clear success/error feedback after scheduling instead of silently doing nothing.
  - Add a scheduled item card in admin view showing exact publish time and countdown/status.
- If a true background scheduler is not available in this client/backend setup, implement the reliable fallback: due arrangements publish the moment any student/admin page loads after the scheduled time, and the student countdown triggers a reload at zero.
- Only if this cannot be made reliable after verification, label the scheduling toggle with a tiny `Beta` badge and wording that it is under development.

### 2. Import and normalize Excel timetable data

- Extract structured data from the uploaded Excel tabs into app data files:
  - teacher-wise schedules
  - class teachers
  - co-class teachers
  - subject teacher assignments
  - class distribution
  - class-wise timetable
  - lab timetable
- Replace/refresh the current timetable data using this workbook as source-of-truth.
- Add a data normalization layer for names:
  - Remove merged helper names in teacher records where needed, e.g. `MS. MANIDHI/ MS. SHAHEEN` → `MS. MANIDHI`.
  - `MS. SULEKHA SHARMA/ MS. CHANCHAL` → `MS. SULEKHA SHARMA`.
  - Strip accidental role prefixes from names where the actual person is after the slash, e.g. `TGT MATHS/ MS. MANISHA YADAV` → `MS. MANISHA YADAV`.
  - Keep designations separately from names.
- Preserve useful relationships for future modules rather than only the generator.

### 3. Fix arrangement generator output correctness

- Ensure every substitute cell displays a real teacher name or `SELF STUDY`, never a subject like `Physical Education`.
- Simplify class labels in the arrangement sheet:
  - Prefer `XI A`, `VI D`, `XII B`, etc.
  - Remove most subject suffixes such as `Value Education`, `AI`, `CT`, `Computer Lab`, `Practical`, `Full` unless needed to distinguish a special combined/practical slot.
- Keep the arrangement sheet close to the uploaded human-made examples: compact rows, clear teacher names, class on top, covering teacher below.
- Add guard logic so non-teacher strings cannot be treated as substitutes.

### 4. Improve suspended/holiday class handling

- Redesign the `Class Off` UI into a clearer grouped selector:
  - Group by class level: VI, VII, VIII, IX, X, XI, XII.
  - Add quick actions like `XI A-D`, `XII A-F`, `All XI`, `All XII`, and `Clear`.
  - Show selected classes in a readable summary.
- Keep the generator logic aligned with the requirement:
  - Suspended class periods do not need coverage.
  - Teachers assigned to suspended classes become available in those periods.
  - Those teachers can be used for substitutions elsewhere.
- Make the wording neutral: no confusing “Principal suspended” phrasing.

### 5. Polish class handling / Arrango Gen UI

- Improve the layout, spacing, and visual hierarchy without changing the working search behavior.
- Make attendance and class-off controls easier on mobile.
- Reduce clutter and remove unnecessary explanatory subheadings where the UI is already clear.
- Keep motion smooth and lightweight.

### 6. Sticky header, cleanup, and version badge

- Make the public/site header visible immediately on page load and sticky everywhere.
- Keep admin mobile header sticky and consistent.
- Remove unnecessary subheadings like “View today’s arrangement” style helper text across the app where it adds clutter.
- Add a subtle `v1.0.0` badge/version line in the footer or credit area.

### 7. Verification before completion

- Verify scheduling by creating a near-future scheduled arrangement and confirming:
  - It appears in admin as scheduled.
  - Student shows upcoming/countdown.
  - It appears after publish time.
  - Active/archive state stays correct.
- Verify workbook import outputs:
  - Teacher count and sample teacher schedules match the Excel.
  - Class teacher/co-class teacher data is present.
  - No merged teacher display names remain.
- Verify generator behavior:
  - No substitute cell shows subject-only text such as Physical Education.
  - Suspended XI/XII classes make affected teachers available.
  - Mobile layout remains usable.

## Main files expected to change

- `src/pages/admin/Upload.tsx`
- `src/pages/admin/Arrangements.tsx`
- `src/pages/Student.tsx`
- `src/pages/admin/ArrangoGen.tsx`
- `src/lib/timetable.ts`
- `src/lib/timetable-data.json`
- new extracted school-data helper file(s)
- `src/lib/generator.ts`
- `src/components/ArrangementSheet.tsx`
- `src/components/SiteHeader.tsx`
- `src/components/SiteFooter.tsx`
- `src/components/CreditLine.tsx`
- one database migration for scheduling policy/function fixes and source-of-truth school data tables if needed  
  

  Hello level, again, the things you had fixed, the scheduling system is currently not working. Nothing even working. I guess you only made the UI, not the database of it  
  Hello Lovable,
  Again, I tested the things you fixed, and I found some important issues.
  First, the scheduling system is currently not working at all. When I set a date and time and upload/schedule an arrangement, nothing happens. I thought maybe it was just a small bug, so I checked the student side as well. There was no countdown, no upcoming arrangement, and even after the scheduled time passed, nothing appeared. Because of this, it feels like only the UI was created and the actual backend/database workflow was never implemented.
  Please properly check the entire scheduling system from end to end:
  Admin schedules arrangement
  Data gets saved in database
  Scheduled arrangement is tracked
  Student side can see upcoming arrangement if applicable
  Countdown works if implemented
  Arrangement automatically publishes at the scheduled time
  If you are not confident you can make the complete scheduling workflow work reliably, then please do not leave a fake feature. Instead, mark it as a Beta Feature with a very small badge and mention that it is currently under development. A beta feature is better than something that looks functional but actually does nothing.
  The next issue is school data.
  I am not fully sure the database currently contains the correct school information. I will provide the actual Excel file. Please use that Excel file as the source of truth and extract everything possible from it.
  I mean everything:
  Teacher-wise data
  Class-wise data
  Class Teachers
  Co-Class Teachers
  Subject assignments
  Lab assignments
  Any teacher-class relationships
  Any useful timetable information
  Please review the entire Excel carefully and update the database properly so future modules can rely on accurate data.
  I also found a bug in the arrangement generator.
  For example, I saw a case where a teacher was absent, but instead of showing the substitute teacher, the arrangement was showing "Physical Education".
  Bro, Physical Education is not coming to teach the class. A teacher is.
  The arrangement should focus on showing:
  Class
  Teacher covering that class
  Example:
  Class 11A → Ms. Sharma
  Not:
  Class 11A → Physical Education
  Also, in most cases, there is no need to display things like:
  Physical Education
  Value Education
  AI
  CT
  Practical
  Real arrangement sheets usually focus on which teacher is covering the class. Please simplify this.
  Another issue is teacher names.
  I found entries such as:
  MS. MANIDHI / MS. SHAHEEN
  Why are names being merged together?
  Please review all teacher records and clean the data. If the correct teacher is MS. MANIDHI, then display only MS. MANIDHI. Please audit the imported data and fix similar cases.
  I also noticed some strange suspended class examples where it looked like principal/suspended logic was not behaving correctly.
  Please improve the Holiday / Suspended Class system.
  Example:
  Classes 11A–11D Holiday
  Classes 12A–12F Holiday
  Classes 6–10 Attend Normally
  In this situation:
  Teachers assigned only to holiday classes should become available.
  Those periods should be treated as free periods.
  The arrangement generator should be able to use those teachers for substitutions.
  Please add a proper section where administrators can mark suspended classes/sections for a selected date.
  The generator should then:
  Exclude suspended classes from coverage requirements
  Treat affected teachers as available
  Use them when generating arrangements
  This should integrate naturally into the arrangement workflow.
  Also please improve the Holiday/Suspended Class UI because right now it feels confusing and not very user-friendly.
  The Class Handling module is working better, and the search is actually decent, but the UI still looks unfinished.
  Please improve:
  Layout
  Readability
  Visual hierarchy
  Mobile responsiveness
  Overall polish
  The goal is that teachers and administrators can understand everything immediately.
  A few final UI requests:
  Add a proper sticky header throughout the web app.
  The header should already be visible on page load and remain consistent throughout the application.
  Please remove unnecessary subheadings wherever possible.
  For example:
  "View Today's Arrangement"
  I prefer a cleaner UI without extra subheading text. Please review the whole application and remove unnecessary ones.
  Since we are preparing for launch, please also add version information.
  Example:
  v1.0.0
  You can place it:
  In the footer
  In About/Settings
  As a small version badge
  Visible but not distracting.
  Before marking this task complete, please verify:
  Scheduling actually works
  Database updates correctly
  Student/Admin views stay synchronized
  Excel data is correctly imported
  Teacher names are cleaned
  No merged teacher records remain
  Arrangement generator shows teachers correctly
  Holiday classes affect teacher availability correctly
  No placeholder functionality remains
  Mobile responsiveness works
  UI is polished and production-ready
  This is intended for real-world school usage and we are getting close to launch, so reliability and correctness are more important than adding new features.
  Please give this final pass your full attention and make sure everything is implemented properly rather than only visually.
  . And also, bro, there, so you fix it again, bro, the scheduling system when I click set the time and date, and when upload arrangement, it doesn't even update anything or nothing happened.
   I thought maybe a bug, so I go to student view and checked for the time. There was no countdown and nothing was there. And even after the time, there was no arrangement. So it's like nothing was, like, whole scheduling system was all fake. Nothing worked out for me and on the web as well. So you must fix that. And also the class of handling system is good, but I am not sure that you have the correct data or not because the actual one that which I have shared you, actual one, okay, Excel. So that PDF from there, you have to get data, all kind of data if you need. I will share a screenshot. There is class wise, teacher wise, and co-class teacher, class teacher, lots of information of everything. So you can get any kind of information from there and update all kind of data in your database. Also, I have seen in the arrangement timetable that Like class 11th is having physical education. Like there was a teacher absent, okay? And there was arrangement of someone, but instead of someone showing, it was showing the physical health education. So it's like, bro, on class 11, no teacher will going to come, who is physical health education,
   bro. Is physical health education going to come? So this was the bug I found out. And there was more bugs, like Miss Sahin slash and another, there was name combined. So that's why I am telling you to update your database of the data you had for our school. I will share you the Excel file and you must get the correct data, okay? And I guess that's all for today. And the class of handling one looking very bad, the UI. So class of system one, you have to improve as well. The search quality, if you say, the search quality is kind of good. It is not saying like in searcher kind of, but it is working very well. But the scheduling and class of handling as well as the data you have, those things you have to work on. So yeah, fix those things. and as well MS. MANIDHI/ MS. SHAHEEN this idk why its like this so must check all data u have from the xlls excel plsss, and also why u write that prinicpal suspended class scan be no bro Example:
  And yes if you have doubt like u cant make this one featrue and polish and everythign so the sheduling system what u can do , if u are not sure u cant do on countdown vie won student and as well on admin the whole shedling system then u can simple if u cant do then only, u can write, on shedulea rrangement u can write, beta feature, means liek an upcoming feature currently not workable, like this something and very small watermark of beta thast it, so teacher can jsu tknow and ye ssimple, this is onyl if u cant do, cause we nee deerythign top notch no msitake tolerated, 
  Classes 11A–11D holiday 
  Classes 12A–12F holiday 
  Classes 6–10 still attend school normally
  In these situations:
  Teachers assigned only to holiday classes become available.
  Those periods should be treated as free periods.
  The arrangement generator should be able to utilize those teachers for substitutions.
  Please add a section where administrators can mark suspended classes/sections for a selected date.
  The generator should then:
  Exclude suspended classes from coverage requirements.
  Treat affected teachers as available during those periods.
  Use them when generating arrangements.
  This should integrate naturally into the existing arrangement workflow. so menas from this as well we can untilize teacehrs okay, so yeah,  
  This all fxoes and updaet thew class holiday class off one ui pls right not its liek via vib vic bruh so confusign make it easy for them as wlel ,
   we dotn want this like and also, THE DATA ALL DAT U CHEKC FROM XLSS ECEL ALL DAT MEANS ALL TECAHER WISE CLASS VISE VLASS ETACEHR CO CLASS ETACEHR LAB A TO Z AND EVERYTHING, 
  SO  EVEN IN FUTUTRE U CAN HANCLDE CAUESE U CAN GET KNOW EVERYTHING ILL PROVIDE THE ECECLE SHEET PLS,
  and also in mis saheen rmeove the backword sone bro they are just for normal one u can remove those names afterwards example, mis mandhi/ mis saheen. so lovable rmeove miss saheen so it  wil be :- miss mandhi right.
  Lovable bro why there is physical healt education in arrangemnet bruh fix that aso u dont need to mention what period they are going to thats it, like class and tecaehr who gong ot vome ot hat eriod thats it, u dotn have to type physic education or value education or ai bruh, in that understtand obeserver the rea teachers one they do goodly ahdled well somethimes thye, if its relly imp then but other vsie thye dont mention that so u dont too check on screenshot bro that u ention in class u aslo u mention ct,valeeducation, ai so ud otn have to be broo, oractical etc... if u think relly imp then do on few case e=where u think cause verywhere and also 
  AND LOVABLE THIS IS GOING TO BE MY LAST PROMPT AND LAST TIME DOT MAKE ANY MISTAKE , EVERYTHIGN HAS TO BE DONE, AND YES AFTER IT WILL LAUNCH IN ALL SCHOOLS OF INDIA SO YEP YOU MSUT BE GOOD NO TIME NOW,  BEST WISHES LOVABLE GIVE YOUR WHOLE POTENTIAL FROM A TO Z  
    
  and also if u dotn mess thigns up i wanna say that, add thign like the stick header is  has to be present even without scrooling like  in homepage only and also in the whole web app pls make sure tat u dotn use subheading please* like for exmaple under stduent ther eis one subheading:- View today's arrangement, so in the whole web app if u find subheading remove it, also if u dotn mess up thigng and do this is as your only one working on and do it profeosnaly so u can do a badge on side crdts side about, version  like 1.0.0 and so u msut on fotter it will be watremark like which version is it on like we goign to launch so it will be 1.0.0, so like this and polish everythign lovable dont make any kind of flugg pls i dotn want any nonsense tolerated!!!!!! One final thing before you start implementation.
  Please do not treat this as a UI update task. The biggest concern is functionality and data accuracy.
  Before marking anything complete, please personally verify the full workflow end-to-end.
  For scheduling, don't assume it works because the UI appears correct. Create a real test arrangement, schedule it a few minutes into the future, confirm it appears in admin as scheduled, confirm the student side can detect it correctly, and confirm it becomes visible after the publish time.
  For the Excel import, please treat the uploaded workbook as the source of truth and verify that teacher names, class teachers, co-class teachers, subject assignments, and timetable relationships are imported correctly. If you find conflicting or merged records, normalize them before they reach the UI.
  For the arrangement generator, verify that substitute entries always show actual teacher names and never subject names such as Physical Education, AI, Value Education, CT, etc. The arrangement sheet should feel like a real school arrangement sheet rather than a timetable export.
  For holiday/suspended classes, please test a real scenario such as XI and XII being off while VI–X continue normally, and verify that affected teachers become available for substitutions.
  My goal is not to have every feature present. My goal is to have every visible feature actually working. If something cannot be implemented reliably, clearly label it as beta rather than presenting it as finished.
  Please focus on correctness, reliability, and production readiness before considering the task complete.  
    
  One additional request regarding the Excel file: please do not only read the first sheet/tab. The workbook contains multiple tabs and important information is distributed across them. Please review every relevant sheet before importing data. Teacher assignments, class teachers, co-class teachers, subject mappings, class distribution, teacher-wise schedules, class-wise schedules, and lab information may exist in different tabs. The goal is to build the database using the complete workbook, not a single sheet. If any tab appears unclear or conflicts with another tab, please explain your interpretation before importing so we avoid incorrect data entering the system.