## Plan

1. **Disable Scheduling cleanly**
  - Keep the Scheduling section visible in Upload.
  - Disable the schedule switch and date/time controls completely.
  - Add a clear Beta badge/watermark and one short unavailable note so it looks intentional, not broken.
  - Remove scheduling behavior from upload submit flow so uploads can only publish now or archive.
  - Change the submit button text so it never says “Schedule arrangement”.
2. **Remove Class V everywhere**
  - Update timetable class constants and class-key parsing to only allow Classes VI–XII.
  - Update the “Classes off today” UI to start at Class VI.
  - Confirm generator/suspended-class logic no longer receives or displays Class V options.
3. **Remove remaining subheadings/helper text across the app**
  - Remove page eyebrow/subtitle text like “Auto Generator”, “Administrative Portal”, and descriptive helper blocks.
  - Remove explanatory helper lines in Arrango Gen, Upload, Dashboard, Admins, Student/Auth where they are not essential.
  - Keep necessary labels, dates, counts, statuses, empty states, and action text.
  - For needed context, keep it compact inside labels/badges/buttons instead of paragraph subheadings.
4. **Verify**
  - Search the codebase again for Class V and known helper phrases.
  - Run a focused test/check after changes to ensure the app still compiles and the affected UI paths are consistent.  
    
  Hello Lovable,
    I completed testing and found 3 important issues that still need to be fixed before I can consider this complete.
    ## 1. Scheduling System Still Not Working
    I tested the scheduling feature again.
    Result:
    - No countdown on Student View.
    - No scheduled arrangement visibility.
    - No automatic publish behavior.
    - No indication that scheduling is active.
    - I could not even find the Beta badge you mentioned.
    From testing, it appears the scheduling system is still non-functional.
    At this point, I do not want a partially working scheduling feature.
    Please keep the Scheduling UI visible, but disable the functionality completely for now.
    Requirements:
    - Keep the scheduling section visible.
    - Disable interaction so users cannot actually use it.
    - Add a small "Beta" badge/watermark.
    - Add a short note indicating that Scheduling is an upcoming feature and currently unavailable.
    - Make it clear that it is intentionally disabled, not broken.
    This is much better than a feature that appears functional but does nothing.
    ---
    ## 2. Remove Class V Completely
    I reviewed the Excel workbook again.
    The workbook is built around Classes VI–XII.
    I do not understand why Class V appears in the application.
    Please remove Class V completely from:
    - Class Off
    - Arrangement Generator
    - Filters
    - Selectors
    - Any related UI
    Only include classes that actually exist in the source workbook.
    The Excel file should remain the source of truth.
    ---
    ## 3. Remove Subheadings Across The Entire Application
    I previously requested this, but it appears only a few locations were updated.
    I mean the entire application.
    Examples:
    - View Today's Arrangement
    - Manage Arrangements
    - Upload Arrangement
    - Explanatory helper text
    - Instructional subtitles
    - "This page allows you to..."
    - Similar descriptive text
    Most of these make the interface feel cluttered and less professional.
    My preference is:
    - Clean page
    - Main title only
    - Actions/buttons
    - Data/content
    If additional explanation is genuinely required, use tooltips, hover states, icons, or contextual help instead of large subheading blocks.
    Please review the whole application and remove unnecessary subheading/helper text wherever possible.
    ---
    These are the final major items I found during testing.
    Please focus on fixing these correctly rather than adding new features.  
    POLISH THE WEB APP,  SO IT GO FOR OFFICIAL LAUNCH!