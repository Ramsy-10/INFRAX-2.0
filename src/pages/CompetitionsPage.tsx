import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CompetitionCategoryView } from '../components/redesign/CompetitionCategoryView';

export function CompetitionsPage() {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (location.hash === '#inter-school') {
      navigate('/competitions/inter-school', { replace: true });
    } else if (location.hash === '#intra-school') {
      navigate('/competitions/intra-school', { replace: true });
    }
  }, [location.hash, navigate]);

  return <CompetitionCategoryView activeCategory="inter-school" showGeneralDocuments />;
}
