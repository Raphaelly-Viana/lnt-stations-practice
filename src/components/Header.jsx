
import northernLogo from '../assets/logo2.png';

function Header({ compact = false }) {
  return (
    <header className={`app-header ${compact ? 'compact-header' : ''}`}>
      <img
        src={northernLogo}
        alt="Northern Electrical Services Logo"
        className="company-logo"
      />

      {!compact && (
        <>
          <h1>LNT Stations Practice</h1>
          <p>Station Management System</p>
        </>
      )}
    </header>
  );
}

export default Header;
