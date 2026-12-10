import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useDialog } from '../../context/DialogContext';
import { getUserProfile } from '../../api/users';
import { getFriends, sendRequest } from '../../api/friends';
import Loader from '../../components/Loader/Loader';
import Icon from '../../components/Icon/Icon';
import Button from '../../components/button/Button';
import Card from '../../components/Card/Card';
import BackButton from '../../components/BackButton/BackButton';
import ProfileSummary, { type PublicProfile } from '../../components/Profile/ProfileSummary';

type UserProfile = PublicProfile & { isFriend?: boolean };

export default function UserProfilePage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { apiFetch, user } = useAuth();
  const { confirm, alert } = useDialog();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isFriend, setIsFriend] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [sendingRequest, setSendingRequest] = useState(false);
  const [requestSent, setRequestSent] = useState(false);

  useEffect(() => {
    const fetchUserProfile = async () => {
      try {
        const data: UserProfile = await getUserProfile(apiFetch, id!);
        setProfile(data);

        if (typeof data.isFriend === 'boolean') {
          setIsFriend(data.isFriend);
        } else if (user?.id !== id) {
          try {
            const friendsList = await getFriends(apiFetch);
            if (Array.isArray(friendsList)) {
              setIsFriend(friendsList.some((f: any) => f.id === id));
            }
          } catch {
            setIsFriend(false);
          }
        }
      } catch (err: any) {
        setError(err.message || t('userProfile.errors.loadFailed'));
      } finally {
        setLoading(false);
      }
    };

    if (id) {
      fetchUserProfile();
    }
  }, [id, apiFetch, user?.id, t]);

  const handleGoToChat = async () => {
    if (!profile) return;

    if (isFriend) {
      navigate(`/chat/${profile.id}`);
      return;
    }

    const shouldSendRequest = await confirm(
      t('userProfile.confirmFriendRequest', {
        name: profile.displayName || profile.username,
      })
    );
    if (!shouldSendRequest) return;

    setSendingRequest(true);
    try {
      await sendRequest(apiFetch, profile.id);
      setRequestSent(true);
      await alert(t('userProfile.alerts.requestSent'));
    } catch (err: any) {
      await alert(err.message || t('userProfile.errors.sendRequestFailed'), { tone: 'error' });
    } finally {
      setSendingRequest(false);
    }
  };

  if (loading) {
    return <Loader />;
  }

  if (error || !profile) {
    return (
      <main className="max-w-[500px] mx-auto my-[120px] px-4">
        <Card padding="lg" className="text-center">
          <p className="text-danger font-bold mb-4">
            {error || t('userProfile.errors.notFound')}
          </p>
          <Button onClick={() => navigate(-1)}>{t('userProfile.buttons.goBack')}</Button>
        </Card>
      </main>
    );
  }

  return (
    <main className="px-4">
      <div className="flex flex-col gap-6 max-w-[600px] mx-auto my-[60px]">
        <BackButton />

        <ProfileSummary profile={profile}>
          {user?.id !== profile.id && (
            <Button
              onClick={handleGoToChat}
              disabled={sendingRequest || requestSent}
              className="w-full flex items-center justify-center gap-2"
            >
              {requestSent ? (
                <>
                  <Icon name="check" size={26} />
                  {t('userProfile.buttons.requestSent')}
                </>
              ) : (
                <>
                  <Icon name="message-circle" size={26} />
                  {sendingRequest
                    ? t('userProfile.buttons.sendingRequest')
                    : t('userProfile.buttons.goToChat')}
                </>
              )}
            </Button>
          )}
        </ProfileSummary>
      </div>
    </main>
  );
}