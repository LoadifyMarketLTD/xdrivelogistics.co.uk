'use client';
import OriginalDiary,{type OriginalDiaryProps} from './original/routes/_app/diary';
import './original/hercules-source-scoped.css';
export default function HerculesDiary(props:OriginalDiaryProps){
  return <div className="hercules-original-surface" data-hercules-diary><OriginalDiary {...props}/></div>;
}
