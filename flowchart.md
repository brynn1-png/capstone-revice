# User Interaction Flowchart for RFID Attendance System

```mermaid
flowchart TD
    A[User Login] --> B[Dashboard]
    B --> C{User Action}
    C --> D[View Attendance]
    C --> E[View Notifications]
    C --> F[Manage Students]
    C --> G[RFID Settings]

    D --> H[Attendance Overview]
    H --> I[Daily Attendance Summary]
    H --> J[Historical Attendance Records]

    E --> K[Notification Log]
    K --> L[Filter Notifications by Date]

    F --> M[Student List]
    M --> N[Add New Student]
    M --> O[Edit Student Info]
    M --> P[Delete Student]

    G --> Q[Configure RFID Scanner]
    Q --> R[Set Scan File Location]
    Q --> S[Set Scan Interval]

    I --> T[Real-time Attendance Updates]
    T --> U[Live Attendance Statistics]

    L --> V[Real-time Notification Updates]
    V --> W[Live Notification Statistics]

    N --> X[Input Student Details]
    X --> Y[Save Student Data]

    O --> Z[Modify Student Details]
    Z --> AA[Update Student Data]

    P --> AB[Confirm Deletion]
    AB --> AC[Remove Student Record]

    R --> AD[Update Scan File Path]
    AD --> AE[Save New Scan File Location]

    S --> AF[Update Scan Interval]
    AF --> AG[Save New Scan Interval]

    %% Styling
    classDef process fill:#e1f5fe,stroke:#01579b,stroke-width:2px
    classDef decision fill:#fff3e0,stroke:#ef6c00,stroke-width:2px
    classDef database fill:#f3e5f5,stroke:#6a1b9a,stroke-width:2px
    classDef ui fill:#e8f5e8,stroke:#2e7d32,stroke-width:2px
    classDef error fill:#ffebee,stroke:#c62828,stroke-width:2px

    class A,B,C,D,E,F,G process
    class C decision
    class H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X,Y,Z,AA,AB,AC,AD,AE,AF,AG database
    class H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X,Y,Z,AA,AB,AC,AD,AE,AF,AG ui
```

## User Interaction Overview

### 1. **Login**
- Users log in to access the system dashboard.

### 2. **Dashboard**
- The dashboard provides an overview of the system's main features.

### 3. **View Attendance**
- Users can view attendance records.
  - **Daily Attendance Summary**: Shows attendance for the current day.
  - **Historical Attendance Records**: Allows users to view past attendance data.

### 4. **View Notifications**
- Users can view notification logs.
  - **Filter Notifications by Date**: Allows users to view notifications for specific dates.

### 5. **Manage Students**
- Users can manage student records.
  - **Add New Student**: Allows users to input and save new student details.
  - **Edit Student Info**: Allows users to modify existing student details.
  - **Delete Student**: Allows users to remove student records.

### 6. **RFID Settings**
- Users can configure RFID scanner settings.
  - **Set Scan File Location**: Allows users to update the file path for RFID scans.
  - **Set Scan Interval**: Allows users to update the interval for scanning.

### 7. **Real-time Features**
- **Real-time Attendance Updates**: Provides live updates on attendance statistics.
- **Real-time Notification Updates**: Provides live updates on notification statistics.

### 8. **System Architecture**

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Web Browser   │    │   Node.js Server│    │   Supabase DB   │
│                 │    │   (Port 3001)   │    │                 │
│ ┌─────────────┐ │    │ ┌─────────────┐ │    │ ┌─────────────┐ │
│ │ scanner.js  │◄┼────┼►│rfid-db-     │◄┼────┼►│ rfid_scans  │ │
│ │             │ │    │ │server.js    │ │    │ │ table       │ │
│ └─────────────┘ │    │ └─────────────┘ │    │ └─────────────┘ │
│                 │    │                 │    │ ┌─────────────┐ │
│ ┌─────────────┐ │    │ ┌─────────────┐ │    │ │ attendance  │ │
│ │ realtime.js │◄┼────┼►│ realtime    │◄┼────┼►│ table       │ │
│ │             │ │    │ │ subscriptions│ │    │ └─────────────┘ │
│ └─────────────┘ │    │ └─────────────┘ │    │ ┌─────────────┐ │
└─────────────────┘    └─────────────────┘    │ │ student_sms │ │
                                              │ │ table       │ │
                                              │ └─────────────┘ │
                                              └─────────────────┘
```

### 9. **Error Handling & Edge Cases**
- Unknown RFID tags logged but don't create attendance.
- Duplicate scans within 3 seconds ignored.
- Database connection failures with retry logic.
- Missing student data handled gracefully.
- Parent notification failures don't block attendance processing.

### 10. **Security Considerations**
- Row Level Security (RLS) enabled on all tables.
- API endpoints validate input data.
- CORS configured for web app access.
- Sensitive data (API keys) stored securely.

This flowchart represents the user interaction workflow for the RFID attendance system, from login to managing attendance and student records, and configuring RFID settings.
