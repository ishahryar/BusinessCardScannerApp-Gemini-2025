import React, { useState, useCallback, useEffect } from 'react';
import { UserProfileData, ContactInfo, AppState, GoogleUser, TokenClient } from './types';
import UserProfile from './components/UserProfile';
import ImageCapture from './components/ImageCapture';
import ResultsDisplay from './components/ResultsDisplay';
import Loader from './components/Loader';
import ConnectAccounts from './components/ConnectAccounts';
import SetupInstructions from './components/SetupInstructions'; // New component
import { extractAndGenerate } from './services/geminiService';
import SparklesIcon from './components/icons/SparklesIcon';
import { GOOGLE_CLIENT_ID } from './config'; // Import the ID
import type { NormalisedImage } from './lib/image';

// This is required for the gapi script loaded in index.html
declare const gapi: any;

// A configured Client ID is a 12-digit project number followed by the Google
// domain. The previous check looked for the literal string "YOUR_GOOGLE_CLIENT_ID",
// which no real or placeholder value ever contained, so the setup screen was
// unreachable dead code.
const isClientIdConfigured = /^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(GOOGLE_CLIENT_ID ?? '');

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(
    isClientIdConfigured ? AppState.CONNECTIONS : AppState.SETUP_REQUIRED
  );

  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null);
  const [googleUser, setGoogleUser] = useState<GoogleUser | null>(null);
  const [tokenClient, setTokenClient] = useState<TokenClient | null>(null);
  const [extractedData, setExtractedData] = useState<ContactInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gapiReady, setGapiReady] = useState(false);

  useEffect(() => {
    if (!isClientIdConfigured) return; // Don't initialize GAPI if setup is needed.

    // This effect initializes the Google API client, which is necessary for the Gmail API.
    const initializeGapiClient = async () => {
      try {
        await new Promise<void>((resolve) => gapi.load('client', resolve));
        await gapi.client.init({
          // Discovery docs tell the client how to interact with the Gmail API.
          discoveryDocs: ['https://www.googleapis.com/discovery/v1/apis/gmail/v1/rest'],
        });
        setGapiReady(true);
      } catch (e) {
        console.error("Error initializing GAPI client", e);
        setError("Could not initialize connection to Google services. Please refresh the page.")
      }
    };

    if (typeof gapi !== 'undefined') {
      initializeGapiClient();
    }
  }, []);

  // These handlers are passed to children that use them as effect dependencies,
  // so they are memoised to avoid re-running those effects on every render.
  const handleConnectionsComplete = useCallback((user: GoogleUser, client: TokenClient) => {
    setGoogleUser(user);
    setTokenClient(client);
    setAppState(AppState.PROFILE);
  }, []);

  const handleProfileSubmit = useCallback((data: UserProfileData) => {
    setUserProfile(data);
    setAppState(AppState.CAPTURE);
  }, []);

  const handleImageCapture = useCallback(async (image: NormalisedImage) => {
    if (!userProfile) {
      setError("User profile is not set. Please go back and fill it out.");
      setAppState(AppState.PROFILE);
      return;
    }
    setAppState(AppState.PROCESSING);
    setError(null);

    try {
      const result = await extractAndGenerate(image, userProfile);
      setExtractedData(result);
      setAppState(AppState.RESULTS);
    } catch (err) {
      console.error(err);
      // Surface the real reason (missing key, blocked response, malformed JSON)
      // rather than always blaming model load.
      setError(err instanceof Error ? err.message : "Failed to process the image. Please try again.");
      setAppState(AppState.CAPTURE);
    }
  }, [userProfile]);

  const handleReset = useCallback(() => {
    setAppState(AppState.CAPTURE);
    setExtractedData(null);
    setError(null);
  }, []);

  const handleProfileEdit = useCallback(() => {
    setAppState(AppState.PROFILE);
  }, []);

  const renderContent = () => {
    switch (appState) {
      case AppState.SETUP_REQUIRED:
        return <SetupInstructions />;
      case AppState.CONNECTIONS:
        return <ConnectAccounts onComplete={handleConnectionsComplete} />;
      case AppState.PROFILE:
        return <UserProfile onSubmit={handleProfileSubmit} initialData={userProfile} />;
      case AppState.CAPTURE:
        return <ImageCapture onCapture={handleImageCapture} onEditProfile={handleProfileEdit} />;
      case AppState.PROCESSING:
        return <Loader message="Analyzing image and crafting responses..." />;
      case AppState.RESULTS:
        return extractedData && googleUser && tokenClient && (
          <ResultsDisplay 
            data={extractedData} 
            onReset={handleReset} 
            googleUser={googleUser}
            tokenClient={tokenClient}
            gapiReady={gapiReady}
          />
        );
      default:
        return <p>Invalid state</p>;
    }
  };

  return (
    <div className="min-h-screen bg-dark-bg text-dark-text flex flex-col items-center p-4 sm:p-6 lg:p-8">
      <header className="w-full max-w-4xl text-center mb-8">
         <div className="flex items-center justify-center gap-3 mb-2">
            <SparklesIcon className="w-8 h-8 text-brand-secondary" />
            <h1 className="text-3xl sm:text-4xl font-bold bg-gradient-to-r from-brand-primary to-brand-secondary text-transparent bg-clip-text">
                Gemini Contact Scanner
            </h1>
        </div>
        <p className="text-dark-text-secondary text-sm sm:text-base">
          Instantly connect with new contacts. Scan, extract, and engage.
        </p>
      </header>
      <main className="w-full max-w-4xl">
        {error && (
            <div className="bg-red-900/50 border border-red-700 text-red-200 px-4 py-3 rounded-lg relative mb-6" role="alert">
                <strong className="font-bold">Error: </strong>
                <span className="block sm:inline">{error}</span>
            </div>
        )}
        {renderContent()}
      </main>
    </div>
  );
};

export default App;