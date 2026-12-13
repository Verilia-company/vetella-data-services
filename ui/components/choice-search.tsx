"use client";
import {useEffect} from "react";
import {installChoiceSearch} from "../../public/assets/choice-search.js";

export function ChoiceSearch(){
  useEffect(installChoiceSearch,[]);
  return null;
}
