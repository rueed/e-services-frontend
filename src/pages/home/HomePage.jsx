import { useEffect, useState } from 'react';
import { adminRequest, requireList } from '../../api/adminRequest';
import { listMyConfiguredServices } from '../../api/servicePermissionsApi';
import { Link, NavLink, useOutletContext } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { canManageOvertimePeriods, isAdmin } from '../../auth/access';
import { listDepartments } from '../../api/departmentsApi';
import Icon from '../../components/Icon';
import Modal from '../../components/Modal';
import { ADMIN_LINKS } from '../../components/adminLinks';
import './home.css';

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
  {
    name: 'Overtime',
    icon: 'time',
    description: 'Record additional working hours.',
    destination: '/overtime',
  },
];

const loadingServices = { loading: true, services: [], error: '' };

export default function HomePage() {


  const { user } = useAuth();

  const [result, setResult] = useState(loadingServices);
  const [configured, setConfigured] = useState(loadingServices);
  const [selectedService, setSelectedService] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (isAdmin(user) || !user.isManager) return;
    const controller = new AbortController();
    listDepartments(controller.signal)
      .then(items => {
        if (!controller.signal.aborted) setDepartments(items);
      })
      .catch(() => {
        if (!controller.signal.aborted) setDepartments([]);
      });
    return () => controller.abort();
  }, [user, attempt]);




  useEffect(() => {   // هي يلي بتشغل عملية جلب الخدمات من ال backend
    const controller = new AbortController();  // هاد object جاهز من java script بستخدمه عشان لو بدي الغي http req
    
    
    
    async function loadServices() {
      try {
        const data = requireList(await adminRequest('services',
          { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) }));
       
          if (!data.every(item => item && typeof item.name === 'string')) throw new Error('The server returned unexpected service details.');
        if (!controller.signal.aborted) setResult({ loading: false, services: data, error: '' });
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure.status !== 401) setResult({ loading: false, services: [], error: failure.message });
      }
    }
    loadServices();
    listMyConfiguredServices(AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]))
      .then(services => {
        if (!controller.signal.aborted) setConfigured({ loading: false, services, error: '' });
      })
      .catch(failure => {
        if (controller.signal.aborted) return;
        if (failure.status !== 401) setConfigured({ loading: false, services: [], error: failure.message });
      });
    return () => controller.abort();
  }, [attempt]);
  const services = [
    ...serviceCards.filter(card => result.services.some(service => service.name === card.name)),
    ...(canManageOvertimePeriods(user, departments) ? [{
      name: 'Overtime Period',
      icon: 'calendar',
      description: 'Set department overtime dates and allocate paid hours.',
      destination: '/overtime-period',
    }] : []),
    ...configured.services
      .filter(service => service.name.trim().toLowerCase() !== 'overtime period')
      .map(service => ({ name: service.name, icon: 'building', description: 'Configured service' })),
  ];

  function retryServices() {
    if (result.error) setResult(loadingServices);
    if (configured.error) setConfigured(loadingServices);
    setAttempt(value => value + 1);
  }

  const { displayRole } = useOutletContext();

  return (
    <>
      <nav className="workspace-nav" aria-label="Main navigation">
        <NavLink to="/"><Icon name="home" />Home</NavLink>
        {services.map(item => item.destination
          ? <NavLink key={item.destination} to={item.destination}><Icon name={item.icon} />{item.name}</NavLink>
          : <button type="button" key={item.name} onClick={() => setSelectedService(item.name)}><Icon name={item.icon} />{item.name}</button>
        )}
        {isAdmin(user) && <details>
          <summary><Icon name="layers" />Administration<Icon name="down" size={18} /></summary>
          {ADMIN_LINKS.map(link => <NavLink key={link.to} to={link.to}><Icon name={link.icon} />{link.label}</NavLink>)}
        </details>}
      </nav>
      <section className="home-welcome">
        <div>
          <p className="home-eyebrow">
            YOUR WORKSPACE
          </p>

          <h1>
            Welcome back, {user.displayName || user.fullName.trim().split(/\s+/)[0]}
          </h1>

          <p className="muted-text">
            A fresh perspective. A step forward.
            Everything you need to make progress.
          </p>

          <span className="home-role">
            {displayRole}
          </span>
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


        </div>

        {result.loading && <p role="status">Loading services...</p>}
        {configured.loading && !result.loading && <p role="status">Loading configured services...</p>}
        {result.error && <div className="admin-error" role="alert">{result.error} <button className="btn btn-secondary" onClick={retryServices}>Try again</button></div>}
        {configured.error && <div className="admin-error" role="alert">
          Could not load configured services. {configured.error} <button className="btn btn-secondary" onClick={retryServices}>Try again</button>
        </div>}
        {!result.loading && !configured.loading && !result.error && !configured.error && services.length === 0 && <p>No services available.</p>}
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
                <button type="button" className="btn btn-secondary home-service-action"
                  onClick={() => setSelectedService(service.name)}>
                  View details
                  <span className="home-service-sr"> for {service.name}</span>
                  <Icon name="arrow" size={18} />
                </button>
              )}
            </article>
          ))}
        </div>
      </section>
      {selectedService && <Modal title={selectedService} onClose={() => setSelectedService(null)}>
        <p>This service has been configured but is not available yet.</p>
      </Modal>}

    </>
  );
}
