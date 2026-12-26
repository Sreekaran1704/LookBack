import * as ImagePicker from 'expo-image-picker';
import { tellProblem } from '../components/Notice';
import { overOurApp } from './away';

// No compression here (quality 1): re-encoding a full-size photo held the page up before it showed, and `photoStore.importPhoto` shrinks it once, when the letter is sealed.
const OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };

/** A photo for a letter, today's or one for later: its file, or null if nothing was chosen (or it couldn't be opened, which is told). */
export async function pickPhoto(from: 'library' | 'camera'): Promise<string | null> {
  try {
    if (from === 'camera' && !(await overOurApp(() => ImagePicker.requestCameraPermissionsAsync())).granted) {
      tellProblem('cameraOff');
      return null;
    }
    const result = await overOurApp(() => (from === 'camera' ? ImagePicker.launchCameraAsync(OPTIONS) : ImagePicker.launchImageLibraryAsync(OPTIONS)));
    return result.canceled ? null : result.assets[0]?.uri ?? null;
  } catch {
    tellProblem('photo');
    return null;
  }
}
