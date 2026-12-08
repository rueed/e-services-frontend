import { useEffect, useState } from 'react';
import { adminRequest, requireList } from '../../api/adminRequest';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Icon from '../../components/Icon';
import './home.css';

// destination: where "Open ..." goes. null = not integrated yet.
const serviceCards = [
  {
    name: 'Performance',
    icon: 'performance',
    description:
      'Manage objectives, track progress, and access performance evaluations.',
    destination: '/performance',
  },
  {
    name: 'Timesheet',
    icon: 'time',
    description:
      'Track and manage working hours and timesheet activities.',
    destination: '/timesheet',
  },
];

export default function HomePage() {


  const { user, token, logout } = useAuth();

  const [result, setResult] = useState({ loading: true,
     services: [],
     error: '' });


  const [attempt, setAttempt] = useState(0);


  useEffect(() => {   // هي يلي بتشغل عملية جلب الخدمات من ال backend
    const controller = new AbortController();  // هاد object جاهز من java script بستخدمه عشان لو بدي الغي http req
    
    
    
    async function loadServices() {
      setResult({ loading: true, services: [], error: '' });
      try {
        const data = requireList(await adminRequest('services', token,
          { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) }));
       
          if (!data.every(item => item && typeof item.name === 'string')) throw new Error('The server returned unexpected service details.');
        if (!controller.signal.aborted) setResult({ loading: false, services: data, error: '' });
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure.status === 401) logout();
        else setResult({ loading: false, services: [], error: failure.message });
      }
    }
    loadServices();
    return () => controller.abort();
  }, [token, logout, attempt]);
  const services = serviceCards.filter(card => result.services.some(service => service.name === card.name));

  // Display Manager for employees with active direct reports.
  const displayRole =
    user.role === 'SuperAdmin' ? 'Super Admin' : user.role === 'ServicesAdmin' ? 'Services Admin' : user.role === 'Admin'
      ? 'Admin'
      : user.isManager
        ? 'Manager'
        : 'Employee';

  return (
    <>
      {/* Welcome Section */}
      <section className="home-welcome">
        <div>
          <p className="home-eyebrow">
            YOUR WORKSPACE
          </p>

          <h1>
            Welcome back, {user.fullName}
          </h1>

          <p className="muted-text">
            A fresh perspective. A step forward.
            Everything you need to make progress.
          </p>

          <span className="home-role">
            {displayRole}
          </span>
        </div>

        <div
          className="home-art"
          aria-hidden="true"
        >
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
      </section>

      {/* Services Section */}
      <section aria-labelledby="services-title">
        <div className="home-section-heading">
          <div>
            <h2 id="services-title">
              Available Services
            </h2>

            <p className="muted-text">
              Your tools for a more productive day.
            </p>
          </div>

          <span className="home-section-meta">
            ONE WORKSPACE. MORE POSSIBILITY.
          </span>
        </div>

        {result.loading && <p role="status">Loading services...</p>}
        {result.error && <div className="admin-error" role="alert">{result.error} <button className="btn btn-secondary" onClick={() => setAttempt(value => value + 1)}>Try again</button></div>}
        {!result.loading && !result.error && result.services.length === 0 && <p>No services available.</p>}
        <div className="home-services">
          {services.map((service) => (
            <article
              className={`card home-service home-service-${service.icon}`}
              key={service.name}
            >
              <div className="home-service-top">
                <span className="home-service-icon">
                  <Icon
                    name={service.icon}
                    size={30}
                  />
                </span>

                {!service.destination && (
                  <span className="home-coming">
                    Coming soon
                  </span>
                )}
              </div>

              <h3>
                {service.name}
              </h3>

              <p className="muted-text">
                {service.description}
              </p>

              {service.destination ? (
                <Link
                  className="btn btn-secondary home-service-action"
                  to={service.destination}
                >
                  Open {service.name}

                  <Icon
                    name="arrow"
                    size={18}
                  />
                </Link>
              ) : (
                <>
                  <button
                    className="btn btn-secondary home-service-action"
                    disabled
                    aria-describedby={`service-${service.icon}-status`}
                  >
                    Open {service.name}

                    <Icon
                      name="arrow"
                      size={18}
                    />
                  </button>

                  <small
                    id={`service-${service.icon}-status`}
                    className="muted-text"
                  >
                    This service will be available once integrated.
                  </small>
                </>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* Bottom Note */}
      <aside className="home-note">
        <span
          className="home-note-dot"
          aria-hidden="true"
        />

        <p>
          Your workspace, connected.

          <span className="muted-text">
            {' '}
            A shared starting point for every team member.
          </span>
        </p>
      </aside>
    </>
  );
}
