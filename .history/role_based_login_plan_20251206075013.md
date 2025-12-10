# Role-Based Login Implementation Plan

## Information Gathered

- **Current Authentication System**: The system uses a basic authentication module (`src/js/auth.js`) with hardcoded credentials (username: 'admin', password: 'admin123'). No roles are defined; only a single admin user exists.
- **Login Interface**: `src/html/login.html` provides a simple login form with username and password fields, handled by `src/js/login.js`.
- **Backend**: The system uses Supabase for data storage, with schema files in `supabase/` directory. No existing users table with roles.
- **Session Management**: Uses localStorage for login status and session timeout (8 hours).
- **Project Structure**: JavaScript-based frontend with HTML pages, no existing role-based access control.

## Plan

### 1. Database Schema Updates
- Create a new `users` table in Supabase with columns: id, username, password_hash, role (admin/teacher), created_at, updated_at.
- Add Row Level Security (RLS) policies for the users table.

### 2. Authentication Module Updates (`src/js/auth.js`)
- Replace hardcoded credential validation with Supabase authentication.
- Add functions to check user roles and permissions.
- Update session management to store user role in localStorage.

### 3. Login Logic Updates (`src/js/login.js`)
- Modify login validation to query Supabase users table.
- Handle different user roles upon successful login (e.g., redirect based on role).

### 4. UI/UX Enhancements
- Optionally update `src/html/login.html` to display role-specific messages or fields if needed.
- Add role-based navigation or feature restrictions in other pages (e.g., dashboard, settings).

### 5. Security Improvements
- Implement password hashing (bcrypt or similar via Supabase functions).
- Add input validation and error handling for login attempts.

## Dependent Files to be Edited
- `supabase/schema.sql`: Add users table and policies.
- `src/js/auth.js`: Core authentication logic overhaul.
- `src/js/login.js`: Update login handling.
- `src/js/supabase-config.js`: Ensure proper Supabase client setup.
- Potentially `src/html/login.html`: Minor UI tweaks if required.

## Followup Steps
- Test login functionality for both admin and teacher roles.
- Implement role-based access control in protected pages (e.g., restrict settings to admins only).
- Add user management features (create/edit/delete users) for admins.
- Update documentation and README with new authentication flow.

## Confirmation
Please confirm if this plan aligns with your requirements. Should I proceed with implementing these changes?
