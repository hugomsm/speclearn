# Spec Delta

## ADDED Requirements

### Requirement: Course introduction history
Progress state SHALL retain enough course-start and introduction history to resolve first-start behavior across course switches.

#### Scenario: Course is started for the first time
- **WHEN** a course is activated and no module in that course has been started, completed, or skipped
- **THEN** progress state SHALL record that the course has started and whether its introduction is due
- **AND** SHALL identify this as the repository's first course start when no earlier course-start record exists

#### Scenario: An active course is resumed
- **WHEN** a course has already been started in the repository
- **THEN** progress state SHALL preserve its prior introduction decision so a resume does not appear to be a new course

#### Scenario: Learner switches courses
- **WHEN** a different course is activated
- **THEN** progress state SHALL retain course-start history for previously active courses while storing the new active course
- **AND** SHALL support determining whether the new course is its first start and whether it is the repository's first course
