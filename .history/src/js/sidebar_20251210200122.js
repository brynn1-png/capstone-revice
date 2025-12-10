// Shared Sidebar Component for Student Attendance System
function renderSidebar() {
    // Check if user has admin role for settings access
    const isAdmin = window.hasRole && window.hasRole('admin');
    const userRole = isAdmin ? 'admin' : 'teacher';
    const roleIcon = isAdmin ? 'fas fa-crown' : 'fas fa-chalkboard-teacher';
    const roleColor = isAdmin ? 'admin-role' : 'teacher-role';

    const sidebarHTML = `
        <nav class="sidebar sidebar-visible">
            <div class="sidebar-header">
                <div class="sidebar-logo">
                    <img src="../assets/JAJ Seal.jpg" alt="JAJ Logo">
                    <h3><i class="fas fa-graduation-cap"></i> Attendance System</h3>
                </div>
                <div class="user-role-indicator ${roleColor}">
                    <i class="${roleIcon}"></i>
                    <span>${userRole.charAt(0).toUpperCase() + userRole.slice(1)}</span>
                </div>
            </div>
            <ul class="sidebar-menu">
                <li><a href="dashboard.html" class="nav-link ${getActiveClass('dashboard.html')}">
                        <i class="fas fa-tachometer-alt"></i> Dashboard
                    </a></li>
                <li><a href="students.html" class="nav-link ${getActiveClass('students.html')}">
                        <i class="fas fa-users"></i> Students
                    </a></li>
                <li><a href="attendance-notifications.html" class="nav-link ${getActiveClass('attendance-notifications.html')}">
                        <i class="fas fa-clipboard-list"></i> Attendance
                    </a></li>
                <li><a href="history.html" class="nav-link ${getActiveClass('history.html')}">
                        <i class="fas fa-history"></i> History
                    </a></li>
                ${isAdmin ? `<li><a href="settings.html" class="nav-link ${getActiveClass('settings.html')}">
                        <i class="fas fa-sliders-h"></i> Settings
                    </a></li>` : ''}
                <li><a href="#" id="logout-btn" class="nav-link" onclick="confirmLogout(event)">
                        <i class="fas fa-sign-out-alt"></i> Logout
                        </a>
                </li>
            </ul>



        </nav>
    `;

    const placeholder = document.getElementById('sidebar-placeholder');
    if (placeholder) {
        placeholder.innerHTML = sidebarHTML;
        initializeSidebarFeatures();
    }
}

function getActiveClass(page) {
    const currentPath = window.location.pathname;
    const currentFile = currentPath.split('/').pop(); // Get the filename from path
    return currentFile === page ? 'active' : '';
}

function initializeSidebarFeatures() {
    // Theme toggle functionality
    const themeToggle = document.querySelector('.theme-toggle-sidebar');
    if (themeToggle) {
        themeToggle.addEventListener('click', function() {
            const currentTheme = document.documentElement.getAttribute('data-theme');
            const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
            document.documentElement.setAttribute('data-theme', newTheme);
            localStorage.setItem('theme', newTheme);

            // Update icon
            const icon = this.querySelector('i');
            if (icon) {
                icon.className = newTheme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
            }
        });

        // Set initial icon based on current theme
        const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
        const icon = themeToggle.querySelector('i');
        if (icon) {
            icon.className = currentTheme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
        }
    }


}



// Initialize sidebar when DOM is loaded
document.addEventListener('DOMContentLoaded', renderSidebar);


