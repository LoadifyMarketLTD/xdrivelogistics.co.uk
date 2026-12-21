import {Empty,EmptyHeader,EmptyTitle,EmptyDescription} from "./ui/empty";
export default function WorkspaceEmptyState({title,description,compact=false}:{title:string;description?:string;compact?:boolean}){
 return <Empty className={compact?"p-6":undefined}><EmptyHeader><EmptyTitle>{title}</EmptyTitle>{description&&<EmptyDescription>{description}</EmptyDescription>}</EmptyHeader></Empty>;
}
